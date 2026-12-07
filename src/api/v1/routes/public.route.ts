import { Router } from "express";
import publicController from "../controllers/public.controller";
import { getAllTeachers } from "../controllers/teacher.controller";
import teacherApplicationController from "../controllers/teacherApplication.controller";
import { validateBody } from "../middlewares/schema.middleware";
import { createTeacherApplicationSchema } from "../schemas/teacherApplication.schema";

const publicRouter = Router();
publicRouter.get("/classes", publicController.getClasses);
publicRouter.get("/classes/:id", publicController.getClassById);

publicRouter.get("/teachers", getAllTeachers);
publicRouter.post(
    "/teacher-applications",
    validateBody(createTeacherApplicationSchema),
    teacherApplicationController.submitApplication
);

export default publicRouter;
