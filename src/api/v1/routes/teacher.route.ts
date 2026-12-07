import { Router } from "express";
import { getAllTeachers, createTeacher, getTeacherById, updateTeacher, deleteTeacher } from "../controllers/teacher.controller";
import teacherApplicationController from "../controllers/teacherApplication.controller";
import { validateBody } from "../middlewares/schema.middleware";
import { teacherCreateSchema, teacherUpdateSchema } from "../schemas/teacher.schema";
import { rejectTeacherApplicationSchema } from "../schemas/teacherApplication.schema";
import { verifyRole } from "../middlewares/verifyrole.middleware";

const router = Router();

// Teacher applications management (Admin only) - placed before /:id routes
router.get(
    "/applications",
    verifyRole(["Admin"]),
    teacherApplicationController.getApplications
);
router.get(
    "/applications/:id",
    verifyRole(["Admin"]),
    teacherApplicationController.getApplicationById
);
router.patch(
    "/applications/:id/approve",
    verifyRole(["Admin"]),
    teacherApplicationController.approveApplication
);
router.patch(
    "/applications/:id/reject",
    verifyRole(["Admin"]),
    validateBody(rejectTeacherApplicationSchema),
    teacherApplicationController.rejectApplication
);
router.post(
    "/applications/:id/resend-activation",
    verifyRole(["Admin"]),
    teacherApplicationController.resendActivation
);

router.get("/", verifyRole(["Admin"]), (req, res) => getAllTeachers(req, res));

router.post("/", verifyRole(["Admin"]), validateBody(teacherCreateSchema), (req, res) => createTeacher(req, res));

router.get("/:id", (req, res) => getTeacherById(req, res));

router.patch(
    "/:id",
    (req, res, next) => validateBody(teacherUpdateSchema(req.params.id))(req, res, next),
    (req, res) => updateTeacher(req, res)
);

router.delete("/:id", verifyRole(["Admin"]), (req, res) => deleteTeacher(req, res));

export default router;
