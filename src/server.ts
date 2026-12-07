import { setServers } from "node:dns";
import { env } from "./config/env";
import { connectDB } from "./config/db";
import app from "./app";
import { Appointment } from "./models/appointment.model";
import { User } from "./models/user.model";

// Only needed if Atlas fails with a "querySrv" DNS error
if (env.usePublicDns) setServers(["1.1.1.1", "8.8.8.8"]);

const start = async () => {
  try {
    await connectDB();

    // Make sure the indexes exist BEFORE we accept requests. The unique
    // (date, time) index is what stops two users booking the same slot.
    await Appointment.syncIndexes();
    await User.syncIndexes();
    console.log("Database indexes are ready");

    app.listen(env.port, () => {
      console.log(`Server running on port ${env.port}`);
    });
  } catch (err) {
    console.error("Mongodb is not connected / server failed to start:", err);
    process.exit(1);
  }
};

start();
