import { Router } from "express";
import { signup, login, getProfile, signupSchema, loginSchema } from "../controllers/auth.controller";
import { validateBody } from "../middleware/validate";
import { checkToken } from "../middleware/middleware";

const router = Router();

router.post("/signup", validateBody(signupSchema), signup);
router.post("/login", validateBody(loginSchema), login);
router.get("/profile", checkToken, getProfile);

export default router;
