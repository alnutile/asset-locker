import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import storageRouter from "./storage";
import assetsRouter from "./assets";
import billingRouter from "./billing";
import adminRouter from "./admin";
import roadmapRouter from "./roadmap";
import integrationsRouter from "./integrations";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(storageRouter);
router.use(assetsRouter);
router.use(billingRouter);
router.use(adminRouter);
router.use(roadmapRouter);
router.use(integrationsRouter);

export default router;
