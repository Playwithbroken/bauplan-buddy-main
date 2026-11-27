import { createClient } from '@supabase/supabase-js';
import { getPrismaClient } from '@bauplan/database';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { parseOrganizationRegistration, provisionOrganizationRegistration } from '../domain/organizationRegistration';
import { authMiddleware } from '../middleware/auth';
import { gatewayReadinessConfig } from '../readiness';
import { parseTeamInvitation, parseTeamRoleChange, parseTeamStatusChange, splitPersonName } from '../domain/teamInvitation';
import { confirmCompanyStorage, parseStorageConfirmation, sameStorageInstallation, storageInstallation, StorageSelectionError } from '../domain/companyStorage';

const router: Router = Router();
const db = getPrismaClient();
const registrationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: { message: 'Zu viele Registrierungsversuche. Bitte versuchen Sie es später erneut.' } },
});
const invitationLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false });

const storageAuditWhere = (organizationId: string) => ({ organizationId, action: 'organization.storage.confirm', resource: 'organization', resourceId: organizationId });

router.get('/storage', authMiddleware, async (req, res) => {
  const identity = req.user;
  if (!identity || !['ADMIN', 'MANAGER', 'USER'].includes(identity.role)) return res.status(403).json({ error: { message: 'Keine Berechtigung für die Speicherangaben.' } });
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const installation = storageInstallation(process.env);
    const company = await db.organization.findUnique({ where: { id: identity.tenantId }, select: { storageConfirmation: true } });
    if (!company) return res.status(404).json({ error: { message: 'Die Firma wurde nicht gefunden.' } });
    const saved = company.storageConfirmation;
    const confirmation = saved ? parseStorageConfirmation(saved) : null;
    const migrationRequired = Boolean(saved && (!installation || !confirmation || !sameStorageInstallation(confirmation.installation, installation)));
    return res.json({ data: { configured: Boolean(installation), installation, confirmation: migrationRequired ? null : confirmation, migrationRequired } });
  } catch {
    return res.status(503).json({ error: { message: 'Die Speicherangaben konnten nicht geladen werden. Bitte erneut versuchen.' } });
  }
});

router.post('/storage/confirm', authMiddleware, async (req, res) => {
  const identity = req.user;
  if (!identity || identity.role !== 'ADMIN') return res.status(403).json({ error: { message: 'Nur die Firmenadministration darf den Speicherort bestätigen.' } });
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const installation = storageInstallation(process.env);
    const confirmation = await db.$transaction(async tx => {
      // Serialize confirmations for this company. A retry cannot create a
      // second binding or silently replace an existing installation.
      await tx.$queryRawUnsafe('SELECT "id" FROM "Organization" WHERE "id" = $1 FOR UPDATE', identity.tenantId);
      const actor = await tx.user.findFirst({ where: { supabaseId: identity.id, organizationId: identity.tenantId, status: 'ACTIVE', role: 'ADMIN' }, select: { id: true } });
      if (!actor) throw new StorageSelectionError(403, 'storage_admin_required', 'Das Administratorkonto ist nicht aktiv.');
      const company = await tx.organization.findUnique({ where: { id: identity.tenantId }, select: { storageConfirmation: true } });
      if (!company) throw new StorageSelectionError(404, 'storage_company_missing', 'Die Firma wurde nicht gefunden.');
      const saved = company.storageConfirmation;
      const result = confirmCompanyStorage(req.body, installation, saved, identity.role);
      if (!saved) {
        const snapshot = { version: result.version, installation: { ...result.installation }, confirmedAt: result.confirmedAt };
        await tx.organization.update({ where: { id: identity.tenantId }, data: { storageConfirmation: snapshot } });
        await tx.auditLog.create({ data: { ...storageAuditWhere(identity.tenantId), userId: actor.id, changes: snapshot } });
      }
      return result;
    });
    return res.json({ data: { configured: true, installation, confirmation, migrationRequired: false } });
  } catch (error) {
    if (error instanceof StorageSelectionError) return res.status(error.status).json({ error: { code: error.code, message: error.message } });
    return res.status(503).json({ error: { message: 'Der Speicherort konnte nicht bestätigt werden. Bitte den aktuellen Stand erneut laden.' } });
  }
});

router.get('/registration-status', (_req, res) => {
  const registration = gatewayReadinessConfig().registration;
  res.setHeader('Cache-Control', 'no-store');
  return res.json({ data: {
    enabled: registration.enabled,
    available: registration.enabled && registration.configured,
    termsUrl: registration.configured ? process.env.TERMS_URL : null,
    privacyUrl: registration.configured ? process.env.PRIVACY_URL : null,
    termsVersion: registration.configured ? process.env.TERMS_VERSION : null,
    privacyVersion: registration.configured ? process.env.PRIVACY_VERSION : null,
  } });
});

router.post('/register', registrationLimiter, async (req, res) => {
  const registration = gatewayReadinessConfig().registration;
  if (!registration.enabled) return res.status(503).json({ error: { message: 'Die Firmenregistrierung ist derzeit nicht freigeschaltet.' } });
  if (!registration.configured) return res.status(503).json({ error: { message: 'Rechtstexte oder Registrierungsdienste sind noch nicht vollständig konfiguriert.' } });
  const input = parseOrganizationRegistration(req.body);
  if (!input) return res.status(400).json({ error: { message: 'Registrierungsdaten sind unvollständig oder ungültig.' } });
  const url = process.env.SUPABASE_URL?.trim();
  const anonKey = process.env.SUPABASE_ANON_KEY?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !anonKey || !serviceKey) return res.status(503).json({ error: { message: 'Die zentrale Registrierung ist nicht vollständig konfiguriert.' } });
  const publicAuth = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const adminAuth = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  try {
    const result = await provisionOrganizationRegistration(input, {
      createAuthUser: async (registration) => {
        const { data, error } = await publicAuth.auth.signUp({ email: registration.email, password: registration.password, options: { emailRedirectTo: process.env.APP_URL, data: { name: [registration.firstName, registration.lastName].filter(Boolean).join(' ') || registration.email.split('@')[0] } } });
        if (error || !data.user) throw new Error(error?.message || 'auth_user_creation_failed');
        // With email confirmation enabled, Supabase deliberately obscures an
        // already registered address by returning a user without identities.
        // Treat that response as a duplicate before provisioning/cleanup so an
        // existing authentication identity can never be deleted.
        if (Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          throw new Error('user_already_registered');
        }
        return { id: data.user.id };
      },
      setTrustedClaims: async (userId, organizationId) => {
        const { error } = await adminAuth.auth.admin.updateUserById(userId, { app_metadata: { organization_id: organizationId, role: 'ADMIN', plan: 'PROFESSIONAL' } });
        if (error) throw new Error('trusted_claims_failed');
      },
      createTenant: async (registration) => {
        await db.$transaction(async (tx) => {
          await tx.organization.create({ data: { id: registration.organizationId, name: registration.companyName, legalName: registration.companyName, slug: registration.slug, email: registration.email, storageSelectionRequired: true } });
          const user = await tx.user.create({ data: { email: registration.email, passwordHash: null, authProvider: 'supabase', firstName: registration.firstName || null, lastName: registration.lastName || null, role: 'ADMIN', status: 'ACTIVE', emailVerified: false, organizationId: registration.organizationId, supabaseId: registration.authUserId } });
          const adminRole = await tx.role.create({ data: { name: 'Admin', description: 'Vollzugriff auf Firma, Benutzer, Rechte und Zahlen', isSystemRole: true, organizationId: registration.organizationId } });
          await tx.role.createMany({ data: [
            { name: 'Projektleitung', description: 'Projekte, Kalkulation, Einkauf und Freigaben', isSystemRole: true, organizationId: registration.organizationId },
            { name: 'Team', description: 'Aufgaben, Zeiten, Arbeitszettel und Lieferannahme', isSystemRole: true, organizationId: registration.organizationId },
          ] });
          await tx.userRoleRelation.create({ data: { userId: user.id, roleId: adminRole.id } });
          const trialEnd = new Date(); trialEnd.setDate(trialEnd.getDate() + 14);
          await tx.subscription.create({ data: { organizationId: registration.organizationId, plan: 'PROFESSIONAL', status: 'TRIALING', endDate: trialEnd } });
          await tx.auditLog.create({ data: {
            userId: user.id,
            organizationId: registration.organizationId,
            action: 'organization.register',
            resource: 'organization',
            resourceId: registration.organizationId,
            changes: {
              acceptedAt: new Date().toISOString(),
              termsVersion: process.env.TERMS_VERSION || 'not-configured',
              privacyVersion: process.env.PRIVACY_VERSION || 'not-configured',
              termsUrl: process.env.TERMS_URL,
              privacyUrl: process.env.PRIVACY_URL,
            },
          } });
        });
      },
      deleteTenant: async (organizationId) => { await db.$transaction(async (tx) => { await tx.user.deleteMany({ where: { organizationId } }); await tx.role.deleteMany({ where: { organizationId } }); await tx.organization.deleteMany({ where: { id: organizationId } }); }); },
      deleteAuthUser: async (userId) => { await adminAuth.auth.admin.deleteUser(userId); },
    });
    return res.status(201).json({ data: { ...result, email: input.email, requiresEmailConfirmation: true } });
  } catch (error) {
    const message = error instanceof Error ? error.message.toLowerCase() : '';
    const duplicate = message.includes('already') || message.includes('unique') || message.includes('registered');
    return res.status(duplicate ? 409 : 502).json({ error: { message: duplicate ? 'Für diese E-Mail-Adresse besteht bereits ein Konto.' : 'Die Firma konnte nicht vollständig angelegt werden.' } });
  }
});

router.post('/session', authMiddleware, async (req, res) => {
  const identity = req.user;
  if (!identity) return res.status(401).json({ error: { message: 'Anmeldung erforderlich.' } });
  if (!identity.emailVerified) return res.status(403).json({ error: { message: 'Bitte bestätigen Sie zuerst Ihre E-Mail-Adresse.' } });
  try {
    const mirroredUser = await db.user.findFirst({
      where: { supabaseId: identity.id, organizationId: identity.tenantId, email: { equals: identity.email, mode: 'insensitive' } },
      select: { id: true, status: true, organization: { select: { id: true, onboardingCompletedAt: true } } },
    });
    if (!mirroredUser || mirroredUser.status !== 'ACTIVE' || mirroredUser.organization.id !== identity.tenantId) {
      return res.status(403).json({ error: { message: 'Das Konto ist keiner aktiven Firma zugeordnet.' } });
    }
    await db.user.update({ where: { id: mirroredUser.id }, data: { emailVerified: true, lastLogin: new Date(), loginAttempts: 0, lockedUntil: null } });
    return res.json({ data: {
      userId: mirroredUser.id,
      organizationId: mirroredUser.organization.id,
      role: identity.role,
      onboardingCompleted: Boolean(mirroredUser.organization.onboardingCompletedAt),
    } });
  } catch {
    return res.status(503).json({ error: { message: 'Das Firmenkonto konnte nicht abgeglichen werden.' } });
  }
});

router.get('/team', authMiddleware, async (req, res) => {
  const identity = req.user;
  if (!identity || (identity.role !== 'ADMIN' && identity.role !== 'MANAGER')) return res.status(403).json({ error: { message: 'Keine Berechtigung für die Teamübersicht.' } });
  try {
    const users = await db.user.findMany({
      where: { organizationId: identity.tenantId, status: { not: 'DELETED' } },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }, { email: 'asc' }],
      select: { id: true, email: true, firstName: true, lastName: true, role: true, status: true, emailVerified: true, lastLogin: true, createdAt: true, supabaseId: true },
    });
    const seatLimit = Math.max(1, Math.min(10_000, Number(process.env.DEFAULT_SEAT_LIMIT || 10) || 10));
    return res.json({ data: { users: users.map(({ supabaseId, ...user }) => ({ ...user, isCurrent: supabaseId === identity.id })), seats: { used: users.filter((user) => user.status === 'ACTIVE').length, limit: seatLimit } } });
  } catch {
    return res.status(503).json({ error: { message: 'Die Teamübersicht konnte nicht geladen werden.' } });
  }
});

router.post('/team/invitations', authMiddleware, invitationLimiter, async (req, res) => {
  const identity = req.user;
  if (!identity || identity.role !== 'ADMIN') return res.status(403).json({ error: { message: 'Nur Administratoren dürfen Mitarbeiter einladen.' } });
  const input = parseTeamInvitation(req.body);
  if (!input) return res.status(400).json({ error: { message: 'Einladungsdaten sind unvollständig oder ungültig.' } });
  const url = process.env.SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const appUrl = process.env.APP_URL?.trim();
  if (!url || !serviceKey || !appUrl) return res.status(503).json({ error: { message: 'Der Einladungsdienst ist nicht vollständig konfiguriert.' } });
  try {
    const parsedAppUrl = new URL(appUrl);
    const localDevelopmentUrl = process.env.NODE_ENV !== 'production' && parsedAppUrl.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(parsedAppUrl.hostname);
    if (parsedAppUrl.protocol !== 'https:' && !localDevelopmentUrl) throw new Error('unsafe_app_url');
  } catch { return res.status(503).json({ error: { message: 'Die Zieladresse für Einladungen ist nicht sicher konfiguriert.' } }); }
  const adminAuth = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  let invitedAuthUserId: string | null = null;
  try {
    const inviter = await db.user.findFirst({ where: { supabaseId: identity.id, organizationId: identity.tenantId, status: 'ACTIVE' }, select: { id: true } });
    if (!inviter) return res.status(403).json({ error: { message: 'Das Administratorkonto ist nicht aktiv.' } });
    const seatLimit = Math.max(1, Math.min(10_000, Number(process.env.DEFAULT_SEAT_LIMIT || 10) || 10));
    const [usedSeats, existing] = await Promise.all([
      db.user.count({ where: { organizationId: identity.tenantId, status: 'ACTIVE' } }),
      db.user.findFirst({ where: { email: { equals: input.email, mode: 'insensitive' } }, select: { id: true } }),
    ]);
    if (existing) return res.status(409).json({ error: { message: 'Für diese E-Mail-Adresse besteht bereits ein Konto.' } });
    if (usedSeats >= seatLimit) return res.status(409).json({ error: { message: `Das Benutzerlimit von ${seatLimit} aktiven Konten ist erreicht.` } });

    const { data, error } = await adminAuth.auth.admin.inviteUserByEmail(input.email, { redirectTo: appUrl, data: { name: input.name } });
    if (error || !data.user) throw new Error(error?.message || 'invite_failed');
    invitedAuthUserId = data.user.id;
    const { error: claimsError } = await adminAuth.auth.admin.updateUserById(data.user.id, { app_metadata: { organization_id: identity.tenantId, role: input.role } });
    if (claimsError) throw new Error('trusted_claims_failed');

    const names = splitPersonName(input.name);
    const created = await db.$transaction(async (tx) => {
      const user = await tx.user.create({ data: { email: input.email, passwordHash: null, authProvider: 'supabase', firstName: names.firstName || null, lastName: names.lastName || null, role: input.role, status: 'ACTIVE', emailVerified: false, organizationId: identity.tenantId, supabaseId: data.user.id } });
      const roleName = input.role === 'MANAGER' ? 'Projektleitung' : 'Team';
      const role = await tx.role.findFirst({ where: { organizationId: identity.tenantId, name: roleName }, select: { id: true } });
      if (!role) throw new Error('role_profile_missing');
      await tx.userRoleRelation.create({ data: { userId: user.id, roleId: role.id } });
      await tx.auditLog.create({ data: { userId: inviter.id, organizationId: identity.tenantId, action: 'team.invite', resource: 'user', resourceId: user.id, changes: { email: input.email, role: input.role, invitedAt: new Date().toISOString() } } });
      return user;
    });
    invitedAuthUserId = null;
    return res.status(201).json({ data: { id: created.id, email: created.email, role: created.role, status: 'INVITED' } });
  } catch (error) {
    if (invitedAuthUserId) await adminAuth.auth.admin.deleteUser(invitedAuthUserId).catch(() => undefined);
    const message = error instanceof Error ? error.message.toLowerCase() : '';
    const duplicate = message.includes('already') || message.includes('registered') || message.includes('unique');
    return res.status(duplicate ? 409 : 502).json({ error: { message: duplicate ? 'Für diese E-Mail-Adresse besteht bereits ein Konto.' : 'Die Einladung konnte nicht vollständig angelegt werden.' } });
  }
});

router.patch('/team/:userId/status', authMiddleware, async (req, res) => {
  const identity = req.user;
  if (!identity || identity.role !== 'ADMIN') return res.status(403).json({ error: { message: 'Nur Administratoren dürfen Konten aktivieren oder deaktivieren.' } });
  const nextStatus = parseTeamStatusChange(req.body);
  if (!nextStatus) return res.status(400).json({ error: { message: 'Statusänderung ist ungültig oder nicht bestätigt.' } });
  const target = await db.user.findFirst({ where: { id: req.params.userId, organizationId: identity.tenantId }, select: { id: true, supabaseId: true, role: true, status: true } });
  if (!target) return res.status(404).json({ error: { message: 'Mitarbeiter wurde nicht gefunden.' } });
  if (!target.supabaseId || target.role === 'ADMIN' || target.supabaseId === identity.id) return res.status(409).json({ error: { message: 'Dieses Administratorkonto kann hier nicht geändert werden.' } });
  if (target.status === nextStatus) return res.json({ data: { id: target.id, status: target.status } });
  const url = process.env.SUPABASE_URL?.trim(); const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey) return res.status(503).json({ error: { message: 'Der zentrale Kontendienst ist nicht konfiguriert.' } });
  const adminAuth = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error: authError } = await adminAuth.auth.admin.updateUserById(target.supabaseId, { ban_duration: nextStatus === 'INACTIVE' ? '876000h' : 'none' });
  if (authError) return res.status(502).json({ error: { message: 'Der zentrale Kontostatus konnte nicht geändert werden.' } });
  try {
    const actor = await db.user.findFirstOrThrow({ where: { supabaseId: identity.id, organizationId: identity.tenantId }, select: { id: true } });
    await db.$transaction(async (tx) => {
      await tx.user.update({ where: { id: target.id }, data: { status: nextStatus } });
      await tx.auditLog.create({ data: { userId: actor.id, organizationId: identity.tenantId, action: nextStatus === 'ACTIVE' ? 'team.reactivate' : 'team.deactivate', resource: 'user', resourceId: target.id, changes: { from: target.status, to: nextStatus, changedAt: new Date().toISOString() } } });
    });
    return res.json({ data: { id: target.id, status: nextStatus } });
  } catch {
    await adminAuth.auth.admin.updateUserById(target.supabaseId, { ban_duration: target.status === 'INACTIVE' ? '876000h' : 'none' }).catch(() => undefined);
    return res.status(503).json({ error: { message: 'Die Statusänderung konnte nicht vollständig gespeichert werden.' } });
  }
});

router.patch('/team/:userId/role', authMiddleware, async (req, res) => {
  const identity = req.user;
  if (!identity || identity.role !== 'ADMIN') return res.status(403).json({ error: { message: 'Nur Administratoren dürfen Rollen ändern.' } });
  const nextRole = parseTeamRoleChange(req.body);
  if (!nextRole) return res.status(400).json({ error: { message: 'Rollenänderung ist ungültig oder nicht bestätigt.' } });
  const target = await db.user.findFirst({ where: { id: req.params.userId, organizationId: identity.tenantId }, select: { id: true, supabaseId: true, role: true } });
  if (!target) return res.status(404).json({ error: { message: 'Mitarbeiter wurde nicht gefunden.' } });
  if (!target.supabaseId || target.role === 'ADMIN' || target.supabaseId === identity.id) return res.status(409).json({ error: { message: 'Dieses Administratorkonto kann hier nicht geändert werden.' } });
  if (target.role === nextRole) return res.json({ data: { id: target.id, role: target.role } });
  const url = process.env.SUPABASE_URL?.trim(); const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey) return res.status(503).json({ error: { message: 'Der zentrale Kontendienst ist nicht konfiguriert.' } });
  const adminAuth = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authProfile, error: profileError } = await adminAuth.auth.admin.getUserById(target.supabaseId);
  if (profileError || !authProfile.user) return res.status(502).json({ error: { message: 'Das zentrale Konto konnte nicht gelesen werden.' } });
  const previousMetadata = authProfile.user.app_metadata ?? {};
  const nextMetadata = { ...previousMetadata, organization_id: identity.tenantId, role: nextRole };
  const { error: claimsError } = await adminAuth.auth.admin.updateUserById(target.supabaseId, { app_metadata: nextMetadata });
  if (claimsError) return res.status(502).json({ error: { message: 'Die zentrale Rolle konnte nicht geändert werden.' } });
  try {
    const actor = await db.user.findFirstOrThrow({ where: { supabaseId: identity.id, organizationId: identity.tenantId }, select: { id: true } });
    await db.$transaction(async (tx) => {
      const profile = await tx.role.findFirst({ where: { organizationId: identity.tenantId, name: nextRole === 'MANAGER' ? 'Projektleitung' : 'Team' }, select: { id: true } });
      if (!profile) throw new Error('role_profile_missing');
      await tx.user.update({ where: { id: target.id }, data: { role: nextRole } });
      await tx.userRoleRelation.deleteMany({ where: { userId: target.id } });
      await tx.userRoleRelation.create({ data: { userId: target.id, roleId: profile.id } });
      await tx.auditLog.create({ data: { userId: actor.id, organizationId: identity.tenantId, action: 'team.role.change', resource: 'user', resourceId: target.id, changes: { from: target.role, to: nextRole, changedAt: new Date().toISOString() } } });
    });
    return res.json({ data: { id: target.id, role: nextRole, requiresNewLogin: true } });
  } catch {
    await adminAuth.auth.admin.updateUserById(target.supabaseId, { app_metadata: previousMetadata }).catch(() => undefined);
    return res.status(503).json({ error: { message: 'Die Rollenänderung konnte nicht vollständig gespeichert werden.' } });
  }
});

export default router;
