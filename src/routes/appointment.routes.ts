import { Router } from "express";
import {
  createAppointment,
  getMyAppointments,
  getAvailableSlots,
  getAppointmentById,
  updateAppointment,
  cancelAppointment,
  createSchema,
  updateSchema,
} from "../controllers/appointment.controller";
import { validateBody } from "../middleware/validate";
import { checkToken } from "../middleware/middleware";

const router = Router();

// Every appointment route is protected
router.use(checkToken);

router.get("/", getMyAppointments);
router.post("/", validateBody(createSchema), createAppointment);

// IMPORTANT: must be declared BEFORE "/:id", otherwise "available-slots" is treated as an id
router.get("/available-slots", getAvailableSlots);

router.get("/:id", getAppointmentById);
router.put("/:id", validateBody(updateSchema), updateAppointment);
router.patch("/:id/cancel", cancelAppointment);

export default router;
