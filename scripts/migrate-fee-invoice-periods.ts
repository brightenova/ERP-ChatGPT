import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();
import mongoose from "mongoose";
import { connectToDatabase } from "../lib/db";
import FeeInvoice from "../models/FeeInvoice";
import FeeStructure from "../models/FeeStructure";

async function main() {
  await connectToDatabase();
  const invoices = await FeeInvoice.find({ billingPeriod: { $exists: false } }).select("_id invoiceNumber feeStructureId").lean();
  if (invoices.length) {
    const structureIds = [...new Set(invoices.map(invoice => String(invoice.feeStructureId)))];
    const structures = await FeeStructure.find({ _id: { $in: structureIds } }).select("_id frequency").lean();
    const frequencyById = new Map<string, string>(structures.map(structure => [String(structure._id), String(structure.frequency)] as const));
    const operations = invoices.map(invoice => {
      const frequency = frequencyById.get(String(invoice.feeStructureId));
      const billingPeriod = frequency === "one_time" ? "one-time" : frequency === "annual" ? "annual" : `legacy-${invoice.invoiceNumber}`;
      return { updateOne: { filter: { _id: invoice._id, billingPeriod: { $exists: false } }, update: { $set: { billingPeriod } } } };
    });
    await FeeInvoice.bulkWrite(operations);
    console.info(`Backfilled billing periods for ${operations.length} existing invoices.`);
  }

  const indexes = await FeeInvoice.collection.indexes();
  const oldIndex = indexes.find(index => index.unique && index.key?.studentId === 1 && index.key?.feeStructureId === 1 && Object.keys(index.key).length === 2);
  if (oldIndex?.name) {
    await FeeInvoice.collection.dropIndex(oldIndex.name);
    console.info(`Removed legacy unique index ${oldIndex.name}.`);
  }
  await FeeInvoice.collection.createIndex(
    { studentId: 1, feeStructureId: 1, billingPeriod: 1 },
    { unique: true, name: "student_fee_structure_period_unique" },
  );
  console.info("Fee invoice billing-period index is ready.");
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : "Fee billing-period migration failed.");
  process.exitCode = 1;
}).finally(async () => {
  await mongoose.disconnect();
});
