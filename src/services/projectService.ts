import { projectsApi, type Project, type CreateProjectInput, type UpdateProjectInput } from './api/projects.api';
import type { Project as LocalProject } from './localDatabaseService';
import { getEnvVar, isProduction } from '@/utils/env';

const usesCentralProjects = () => getEnvVar('VITE_USE_API') === 'true' || isProduction();
const requireCentralConnection = () => {
  if (!navigator.onLine) throw new Error('Zentrale Projekte benötigen eine Online-Verbindung. Es wurden keine lokalen Ersatzdaten verwendet oder Änderungen vorgemerkt.');
};
// Never initialize legacy queue migrations, timers or shared storage in central mode.
const localProjectStorage = async () => {
  const [{ db }, { offlineSync }] = await Promise.all([import('./localDatabaseService'), import('./offlineSyncService')]);
  return { db, offlineSync };
};

export class ProjectService {
  /**
   * Get all projects
   */
  static async getAll(params?: { status?: string; search?: string; archive?: 'active' | 'include' | 'only' }): Promise<Project[]> {
    if (usesCentralProjects()) {
      requireCentralConnection();
      return projectsApi.getAll(params);
    }
    const { db } = await localProjectStorage();
    let collection = db.projects.toCollection();
    
    if (params?.status && params.status !== 'all') {
      collection = db.projects.where('status').equals(params.status);
    }
    
    const localProjects = await collection.toArray();
    
    return localProjects.map(p => ({
      ...p,
      customer: p.customer || p.customerName,
    })) as unknown as Project[];
  }

  /**
   * Get project by ID
   */
  static async getById(id: string): Promise<Project | null> {
    if (usesCentralProjects()) {
      requireCentralConnection();
      return projectsApi.getById(id);
    }
    const { db } = await localProjectStorage();
    return db.projects.get(id) as unknown as Project | null;
  }

  /**
   * Create new project
   */
  static async create(data: CreateProjectInput): Promise<Project> {
    if (usesCentralProjects()) {
      requireCentralConnection();
      return projectsApi.create(data);
    }
    const { db, offlineSync } = await localProjectStorage();
    const id = `PRJ-${Date.now()}`;
    const now = new Date().toISOString();
    
    const project: Project = {
      ...data,
      id,
      status: 'planning',
      progress: 0,
      spent: 0,
      createdAt: now,
      updatedAt: now,
    } as Project;

    // Save to local database immediately
    await db.projects.put(project as unknown as LocalProject);
    
    // Queue for sync
    await offlineSync.queueAction('projects', 'create', project);

    return project;
  }

  /**
   * Update project
   */
  static async update(id: string, data: UpdateProjectInput): Promise<Project | null> {
    if (usesCentralProjects()) {
      requireCentralConnection();
      return projectsApi.update(id, data);
    }
    const { db, offlineSync } = await localProjectStorage();
    const existing = await db.projects.get(id);
    if (!existing) return null;

    const updated: Project = {
      ...existing as unknown as Project,
      ...data,
      updatedAt: new Date().toISOString()
    };

    await db.projects.put(updated as unknown as LocalProject);
    
    // Queue for sync
    await offlineSync.queueAction('projects', 'update', updated, id);

    return updated;
  }

  /**
   * Delete project
   */
  static async delete(id: string): Promise<boolean> {
    if (usesCentralProjects()) {
      requireCentralConnection();
      await projectsApi.delete(id);
      return true;
    }
    const { db, offlineSync } = await localProjectStorage();
    const existing = await db.projects.get(id);
    if (!existing) return false;

    await db.projects.delete(id);

    // Queue for sync
    await offlineSync.queueAction('projects', 'delete', existing, id);

    return true;
  }

  /**
   * Archive project
   */
  static async archive(id: string): Promise<Project | null> {
    if (usesCentralProjects()) {
      requireCentralConnection();
      return projectsApi.archive(id);
    }
    const { db, offlineSync } = await localProjectStorage();
    const existing = await db.projects.get(id);
    if (!existing) return null;

    const updated: Project = {
      ...(existing as unknown as Project),
      status: "archived",
      updatedAt: new Date().toISOString(),
    };

    await db.projects.put(updated as unknown as LocalProject);
    await offlineSync.queueAction("projects", "update", updated, id);

    return updated;
  }

  static async restore(id: string): Promise<Project> {
    if (!usesCentralProjects()) throw new Error('Wiederherstellen ist nur für das zentrale Projektarchiv verfügbar.');
    requireCentralConnection();
    return projectsApi.restore(id);
  }

  /**
   * Get project statistics
   */
  static async getStats(id: string) {
    if (usesCentralProjects()) {
      requireCentralConnection();
      return projectsApi.getStats(id);
    }

    // Simple local calculation as fallback
    return {
      totalTasks: 0,
      completedTasks: 0,
      overdueTasks: 0,
      teamMembers: 1,
      progress: 0,
    };
  }
}
