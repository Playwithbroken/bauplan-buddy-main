import { Router } from 'express';
import { getPrismaClient } from '@bauplan/database';
import { createLaborRouter } from './labor';
import { createCostAdjustmentRouter } from './costAdjustments';
import { createCostPlanRouter } from './costPlans';
import agendaRouter from './agenda';
import { createProjectRouter } from './projectCrud';
import { createProjectDrawingsRouter } from './projectDrawings';
import { createDashboardPreferencesRouter } from './dashboardPreferences';

const router: Router = Router();
router.use(createLaborRouter(getPrismaClient()));
router.use(createCostAdjustmentRouter(getPrismaClient()));
router.use(createCostPlanRouter(getPrismaClient()));
router.use(agendaRouter);
router.use(createDashboardPreferencesRouter(getPrismaClient()));
router.use(createProjectDrawingsRouter(getPrismaClient()));
router.use(createProjectRouter(getPrismaClient()));

export default router;
