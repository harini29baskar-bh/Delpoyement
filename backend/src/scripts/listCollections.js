
import "dotenv/config";
import mongoose from "mongoose";

async function inspectCollections() {
  try {
    await mongoose.connect(process.env.MONGO_URI);

    console.log("MongoDB Connected Successfully!\n");

    const db = mongoose.connection.db;
    const collections = await db.listCollections().toArray();

    console.log("COLLECTION DATA SUMMARY\n");

    for (const collection of collections) {
      const count = await db
        .collection(collection.name)
        .countDocuments();

      console.log(`${collection.name}: ${count} records`);
    }

  } catch (error) {
    console.error("Error:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

inspectCollections();
