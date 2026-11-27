import { Router } from 'express';
import { getPrismaClient, Prisma } from '@bauplan/database';
import {
  calculateServiceRecipe,
  calculateWageGroupRates,
  validateValidityWindow,
  type RecipeComponentKind,
  type ServiceRecipeComponentInput,
  type WageGroupCategory,
} from '@bauplan/common';
import type { OrganizationRequest } from '../middleware/organization';
import { requireQuotePipelinePermission } from '../middleware/quotePipelineAccess';

const router: Router = Router();
const db = getPrismaClient();

const WAGE_CATEGORIES = new Set<WageGroupCategory>([
  'HELPER',
  'JOURNEYMAN',
  'MASTER',
  'WORKSHOP',
  'MONTAGE',
  'OTHER',
]);

const COMPONENT_KINDS = new Set<RecipeComponentKind>([
  'LABOR',
  'MATERIAL',
  'EQUIPMENT',
  'SUBCONTRACTOR',
  'SETUP_FREIGHT',
]);

const trimmedText = (value: unknown, max: number): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= max ? trimmed : null;
};

const optionalText = (value: unknown, max: number): string | null => {
  if (value === undefined || value === null || value === '') return null;
  return trimmedText(value, max);
};

const toIsoDate = (value: Date | null | undefined): string | null =>
  value ? value.toISOString().slice(0, 10) : null;

const serializeWageGroup = (row: any) => {
  const rates = calculateWageGroupRates({
    hourlyCostRate: String(row.hourlyCostRate),
    overheadPercent: String(row.overheadPercent),
    hourlySellRate: String(row.hourlySellRate),
  });
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    category: row.category,
    hourlyCostRate: String(row.hourlyCostRate),
    overheadPercent: String(row.overheadPercent),
    hourlySellRate: String(row.hourlySellRate),
    effectiveHourlyCostRate: rates.ok ? rates.value.effectiveHourlyCostRate : null,
    marginPerHour: rates.ok ? rates.value.marginPerHour : null,
    marginPercent: rates.ok ? rates.value.marginPercent : null,
    validFrom: toIsoDate(row.validFrom),
    validTo: toIsoDate(row.validTo),
    sourceNote: row.sourceNote ?? null,
    active: Boolean(row.active),
    version: row.version,
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : row.updatedAt,
  };
};

const serializeRecipe = (row: any) => {
  const items: ServiceRecipeComponentInput[] = (row.items ?? []).map((item: any) => ({
    position: item.position,
    kind: item.kind,
    description: item.description,
    unit: item.unit,
    quantity: String(item.quantity),
    costUnitPrice: String(item.costUnitPrice),
    sellUnitPrice: String(item.sellUnitPrice),
    isOneTimeSetup: Boolean(item.isOneTimeSetup),
    wageGroupId: item.wageGroupId ?? null,
    wageGroupVersion: item.wageGroupVersion ?? null,
    positionTemplateId: item.positionTemplateId ?? null,
    positionTemplateVersion: item.positionTemplateVersion ?? null,
    sourceNote: item.sourceNote ?? null,
  }));
  const unitCalc = calculateServiceRecipe({
    components: items,
    targetQuantity: '1',
    taxRate: String(row.taxRate),
  });
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    positionTitle: row.positionTitle ?? null,
    description: row.description,
    unit: row.unit,
    taxRate: String(row.taxRate),
    validFrom: toIsoDate(row.validFrom),
    validTo: toIsoDate(row.validTo),
    sourceNote: row.sourceNote ?? null,
    active: Boolean(row.active),
    version: row.version,
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : row.updatedAt,
    items,
    unitSummary: unitCalc.ok ? unitCalc.value : null,
  };
};

router.get(
  '/wage-groups',
  requireQuotePipelinePermission('CALCULATION_HISTORY_READ'),
  async (req: OrganizationRequest, res) => {
    const organizationId = req.tenantId;
    if (!organizationId) return res.status(401).json({ error: 'Tenant context is required' });
    const activeOnly = req.query.activeOnly === 'true';
    try {
      const rows = await db.commercialWageGroup.findMany({
        where: { organizationId, ...(activeOnly ? { active: true } : {}) },
        orderBy: [{ category: 'asc' }, { code: 'asc' }],
      });
      return res.json({ data: rows.map(serializeWageGroup) });
    } catch {
      return res.status(500).json({ error: 'wage_groups_fetch_failed' });
    }
  },
);

router.post(
  '/wage-groups',
  requireQuotePipelinePermission('SETTINGS_UPDATE'),
  async (req: OrganizationRequest, res) => {
    const organizationId = req.tenantId;
    if (!organizationId) return res.status(401).json({ error: 'Tenant context is required' });
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const code = trimmedText(body.code, 40);
    const name = trimmedText(body.name, 120);
    const category = body.category as WageGroupCategory;
    if (!code || !name || !WAGE_CATEGORIES.has(category)) {
      return res.status(400).json({ error: 'wage_group_input_invalid' });
    }
    const rates = calculateWageGroupRates({
      hourlyCostRate: body.hourlyCostRate,
      overheadPercent: body.overheadPercent ?? '0',
      hourlySellRate: body.hourlySellRate,
    });
    if (!rates.ok) {
      return res.status(400).json({ error: (rates as { code: string }).code });
    }
    const validity = validateValidityWindow(body.validFrom, body.validTo);
    if (!validity.ok) {
      return res.status(400).json({ error: (validity as { code: string }).code });
    }
    const sourceNote = optionalText(body.sourceNote, 300);
    try {
      const created = await db.commercialWageGroup.create({
        data: {
          organizationId,
          code,
          name,
          category,
          hourlyCostRate: new Prisma.Decimal(rates.value.hourlyCostRate),
          overheadPercent: new Prisma.Decimal(rates.value.overheadPercent),
          hourlySellRate: new Prisma.Decimal(rates.value.hourlySellRate),
          validFrom: validity.value.validFrom ? new Date(`${validity.value.validFrom}T00:00:00Z`) : null,
          validTo: validity.value.validTo ? new Date(`${validity.value.validTo}T00:00:00Z`) : null,
          sourceNote,
          active: body.active !== false,
          createdBy: trimmedText(req.header('x-user-id'), 128),
          updatedBy: trimmedText(req.header('x-user-id'), 128),
        },
      });
      return res.status(201).json({ data: serializeWageGroup(created) });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        return res.status(409).json({ error: 'wage_group_code_conflict' });
      }
      return res.status(500).json({ error: 'wage_group_create_failed' });
    }
  },
);

router.patch(
  '/wage-groups/:id',
  requireQuotePipelinePermission('SETTINGS_UPDATE'),
  async (req: OrganizationRequest, res) => {
    const organizationId = req.tenantId;
    if (!organizationId) return res.status(401).json({ error: 'Tenant context is required' });
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const expectedVersion = Number(body.expectedVersion);
    if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 1) {
      return res.status(400).json({ error: 'wage_group_version_required' });
    }
    try {
      const existing = await db.commercialWageGroup.findFirst({
        where: { id: req.params.id, organizationId },
      });
      if (!existing) return res.status(404).json({ error: 'wage_group_not_found' });
      if (existing.version !== expectedVersion) {
        return res.status(409).json({ error: 'wage_group_version_conflict' });
      }
      const name = body.name !== undefined ? trimmedText(body.name, 120) : existing.name;
      const category = (body.category ?? existing.category) as WageGroupCategory;
      if (!name || !WAGE_CATEGORIES.has(category)) {
        return res.status(400).json({ error: 'wage_group_input_invalid' });
      }
      const rates = calculateWageGroupRates({
        hourlyCostRate: body.hourlyCostRate ?? String(existing.hourlyCostRate),
        overheadPercent: body.overheadPercent ?? String(existing.overheadPercent),
        hourlySellRate: body.hourlySellRate ?? String(existing.hourlySellRate),
      });
      if (!rates.ok) {
        return res.status(400).json({ error: (rates as { code: string }).code });
      }
      const validity = validateValidityWindow(
        body.validFrom !== undefined ? body.validFrom : toIsoDate(existing.validFrom),
        body.validTo !== undefined ? body.validTo : toIsoDate(existing.validTo),
      );
      if (!validity.ok) {
        return res.status(400).json({ error: (validity as { code: string }).code });
      }
      const updated = await db.commercialWageGroup.update({
        where: { id: existing.id },
        data: {
          name,
          category,
          hourlyCostRate: new Prisma.Decimal(rates.value.hourlyCostRate),
          overheadPercent: new Prisma.Decimal(rates.value.overheadPercent),
          hourlySellRate: new Prisma.Decimal(rates.value.hourlySellRate),
          validFrom: validity.value.validFrom ? new Date(`${validity.value.validFrom}T00:00:00Z`) : null,
          validTo: validity.value.validTo ? new Date(`${validity.value.validTo}T00:00:00Z`) : null,
          sourceNote: body.sourceNote !== undefined ? optionalText(body.sourceNote, 300) : existing.sourceNote,
          active: typeof body.active === 'boolean' ? body.active : existing.active,
          version: { increment: 1 },
          updatedBy: trimmedText(req.header('x-user-id'), 128),
        },
      });
      return res.json({ data: serializeWageGroup(updated) });
    } catch {
      return res.status(500).json({ error: 'wage_group_update_failed' });
    }
  },
);

router.get(
  '/service-recipes',
  requireQuotePipelinePermission('CALCULATION_HISTORY_READ'),
  async (req: OrganizationRequest, res) => {
    const organizationId = req.tenantId;
    if (!organizationId) return res.status(401).json({ error: 'Tenant context is required' });
    const activeOnly = req.query.activeOnly === 'true';
    try {
      const rows = await db.commercialServiceRecipe.findMany({
        where: { organizationId, ...(activeOnly ? { active: true } : {}) },
        include: { items: { orderBy: { position: 'asc' } } },
        orderBy: [{ code: 'asc' }],
      });
      return res.json({ data: rows.map(serializeRecipe) });
    } catch {
      return res.status(500).json({ error: 'service_recipes_fetch_failed' });
    }
  },
);

router.post(
  '/service-recipes',
  requireQuotePipelinePermission('SETTINGS_UPDATE'),
  async (req: OrganizationRequest, res) => {
    const organizationId = req.tenantId;
    if (!organizationId) return res.status(401).json({ error: 'Tenant context is required' });
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const code = trimmedText(body.code, 40);
    const name = trimmedText(body.name, 150);
    const positionTitle = optionalText(body.positionTitle, 150);
    const description = trimmedText(body.description, 4000);
    const unit = trimmedText(body.unit, 24);
    if (!code || !name || !description || !unit || !Array.isArray(body.items)) {
      return res.status(400).json({ error: 'service_recipe_input_invalid' });
    }
    const validity = validateValidityWindow(body.validFrom, body.validTo);
    if (!validity.ok) {
      return res.status(400).json({ error: (validity as { code: string }).code });
    }
    const rawItems: ServiceRecipeComponentInput[] = [];
    for (let index = 0; index < body.items.length; index += 1) {
      const item = body.items[index];
      const itemDesc = trimmedText(item?.description, 500);
      const itemUnit = trimmedText(item?.unit, 24);
      const kind = item?.kind as RecipeComponentKind;
      if (!itemDesc || !itemUnit || !COMPONENT_KINDS.has(kind)) {
        return res.status(400).json({ error: 'service_recipe_item_invalid' });
      }
      rawItems.push({
        position: index + 1,
        kind,
        description: itemDesc,
        unit: itemUnit,
        quantity: item.quantity,
        costUnitPrice: item.costUnitPrice,
        sellUnitPrice: item.sellUnitPrice,
        isOneTimeSetup: Boolean(item.isOneTimeSetup || kind === 'SETUP_FREIGHT'),
        wageGroupId: optionalText(item.wageGroupId, 128),
        positionTemplateId: optionalText(item.positionTemplateId, 128),
        sourceNote: optionalText(item.sourceNote, 300),
      });
    }
    const calc = calculateServiceRecipe({
      components: rawItems,
      targetQuantity: '1',
      taxRate: body.taxRate ?? '19',
    });
    if (!calc.ok) {
      return res.status(400).json({ error: (calc as { code: string }).code });
    }

    try {
      const created = await db.$transaction(async tx => {
        const enrichedItems = [];
        for (const line of calc.value.lines) {
          let wageGroupVersion: number | null = null;
          if (line.wageGroupId) {
            const wg = await tx.commercialWageGroup.findFirst({
              where: { id: line.wageGroupId, organizationId, active: true },
              select: { version: true },
            });
            if (!wg) throw new Error('wage_group_reference_not_found');
            wageGroupVersion = wg.version;
          }
          let positionTemplateVersion: number | null = null;
          if (line.positionTemplateId) {
            const pt = await tx.commercialPositionTemplate.findFirst({
              where: { id: line.positionTemplateId, organizationId, active: true },
              select: { version: true },
            });
            if (!pt) throw new Error('position_template_reference_not_found');
            positionTemplateVersion = pt.version;
          }
          enrichedItems.push({
            organizationId,
            position: line.position,
            kind: line.kind,
            wageGroupId: line.wageGroupId,
            wageGroupVersion,
            positionTemplateId: line.positionTemplateId,
            positionTemplateVersion,
            description: line.description,
            unit: line.unit,
            quantity: new Prisma.Decimal(line.quantity),
            costUnitPrice: new Prisma.Decimal(line.costUnitPrice),
            sellUnitPrice: new Prisma.Decimal(line.sellUnitPrice),
            isOneTimeSetup: line.isOneTimeSetup,
            sourceNote: line.sourceNote,
          });
        }

        const recipe = await tx.commercialServiceRecipe.create({
          data: {
            organizationId,
            code,
            name,
            positionTitle,
            description,
            unit,
            taxRate: new Prisma.Decimal(calc.value.taxRate),
            validFrom: validity.value.validFrom ? new Date(`${validity.value.validFrom}T00:00:00Z`) : null,
            validTo: validity.value.validTo ? new Date(`${validity.value.validTo}T00:00:00Z`) : null,
            sourceNote: optionalText(body.sourceNote, 300),
            active: body.active !== false,
            createdBy: trimmedText(req.header('x-user-id'), 128),
            updatedBy: trimmedText(req.header('x-user-id'), 128),
          },
        });
        await tx.commercialServiceRecipeItem.createMany({
          data: enrichedItems.map(item => ({ ...item, recipeId: recipe.id })),
        });
        const items = await tx.commercialServiceRecipeItem.findMany({
          where: { organizationId, recipeId: recipe.id },
          orderBy: { position: 'asc' },
        });
        return { ...recipe, items };
      });
      return res.status(201).json({ data: serializeRecipe(created) });
    } catch (error) {
      if (error instanceof Error && (error.message === 'wage_group_reference_not_found' || error.message === 'position_template_reference_not_found')) {
        return res.status(400).json({ error: error.message });
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        return res.status(409).json({ error: 'service_recipe_code_conflict' });
      }
      return res.status(500).json({ error: 'service_recipe_create_failed' });
    }
  },
);

router.post(
  '/service-recipes/:id/preview',
  requireQuotePipelinePermission('CALCULATION_HISTORY_READ'),
  async (req: OrganizationRequest, res) => {
    const organizationId = req.tenantId;
    if (!organizationId) return res.status(401).json({ error: 'Tenant context is required' });
    const targetQuantity = req.body?.targetQuantity ?? '1';
    try {
      const recipe = await db.commercialServiceRecipe.findFirst({
        where: { id: req.params.id, organizationId },
        include: { items: { orderBy: { position: 'asc' } } },
      });
      if (!recipe) return res.status(404).json({ error: 'service_recipe_not_found' });
      const calc = calculateServiceRecipe({
        components: recipe.items.map(item => ({
          position: item.position,
          kind: item.kind,
          description: item.description,
          unit: item.unit,
          quantity: String(item.quantity),
          costUnitPrice: String(item.costUnitPrice),
          sellUnitPrice: String(item.sellUnitPrice),
          isOneTimeSetup: item.isOneTimeSetup,
          wageGroupId: item.wageGroupId,
          wageGroupVersion: item.wageGroupVersion,
          positionTemplateId: item.positionTemplateId,
          positionTemplateVersion: item.positionTemplateVersion,
          sourceNote: item.sourceNote,
        })),
        targetQuantity,
        taxRate: String(recipe.taxRate),
      });
      if (!calc.ok) {
        return res.status(400).json({ error: (calc as { code: string }).code });
      }
      return res.json({
        data: {
          recipeId: recipe.id,
          recipeCode: recipe.code,
          recipeVersion: recipe.version,
          unit: recipe.unit,
          calculation: calc.value,
          frozenCalculationTrace: {
            recipeId: recipe.id,
            recipeCode: recipe.code,
            recipeVersion: recipe.version,
            sourceNote: recipe.sourceNote ?? null,
            validFrom: toIsoDate(recipe.validFrom),
            validTo: toIsoDate(recipe.validTo),
            calculatedAt: new Date().toISOString(),
          },
        },
      });
    } catch {
      return res.status(500).json({ error: 'service_recipe_preview_failed' });
    }
  },
);

export default router;
