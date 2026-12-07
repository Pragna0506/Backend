import "dotenv/config";

const required = ["MONGO_URI", "JWT_SECRET"] as const;

for (const key of required) {
  if (!process.env[key]) {
    console.error(`Missing required environment variable: ${key} (check your .env file)`);
    process.exit(1);
  }
}

const num = (value: string | undefined, fallback: number) => {
  const n = Number(value);
  return value !== undefined && value !== "" && Number.isFinite(n) ? n : fallback;
};

export const env = {
  port: num(process.env.PORT, 8000),
  mongoUri: process.env.MONGO_URI as string,
  jwtSecret: process.env.JWT_SECRET as string,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "1d",
  slotStartHour: num(process.env.SLOT_START_HOUR, 9),
  slotEndHour: num(process.env.SLOT_END_HOUR, 17),
  slotDurationMinutes: num(process.env.SLOT_DURATION_MINUTES, 30),
  timezoneOffsetMinutes: num(process.env.TIMEZONE_OFFSET_MINUTES, 330),
  usePublicDns: process.env.USE_PUBLIC_DNS === "true",
  isProduction: process.env.NODE_ENV === "production",
};
