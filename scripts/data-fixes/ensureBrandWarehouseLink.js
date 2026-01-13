/**
 * ensureBrandWarehouseLink.js
 * 
 * Purpose:
 * Ensures a specific Brand ↔ Warehouse association exists in the junction table.
 * 
 * Behavior:
 * - Idempotent: Checks if the link exists before attempting creation.
 * - Safe: Will not duplicate rows.
 * - Operational: Intended for local/staging data correction or initialization.
 * 
 * Usage:
 * node scripts/data-fixes/ensureBrandWarehouseLink.js
 * 
 * Configuration (Env Vars):
 * - BRAND_ID (default: 1)
 * - WAREHOUSE_ID (default: 1)
 */

const path = require('path');
require("dotenv").config({ path: path.resolve(__dirname, '../../.env') });

const { sequelize } = require("../../api/db/dbConfig");
const brandWarehouses = require("../../api/models/brandWarehouses");

const BRAND_ID = process.env.BRAND_ID || 1;
const WAREHOUSE_ID = process.env.WAREHOUSE_ID || 1;

const linkData = async () => {
    try {
        await sequelize.authenticate();
        console.log("🔌 Database Connected.");

        console.log(`🔗 Checking Link: Brand[${BRAND_ID}] <-> Warehouse[${WAREHOUSE_ID}]...`);

        // 1. Idempotency Check
        const exists = await brandWarehouses.findOne({
            where: {
                brandId: BRAND_ID,
                warehouseId: WAREHOUSE_ID
            }
        });

        if (exists) {
            console.log("✅ Link already exists. No action needed.");
        } else {
            console.log("⚠️ Link missing. Creating...");
            const newLink = await brandWarehouses.create({
                brandId: BRAND_ID,
                warehouseId: WAREHOUSE_ID
            });
            console.log("🎉 Link Created Successfully:", JSON.stringify(newLink.toJSON()));
        }

    } catch (err) {
        console.error("❌ Link Operation Failed:", err);
        if (err.parent) console.error("🔍 SQL Error:", err.parent); // Log specific SQL error
        process.exitCode = 1; // Set exit code for failure
    } finally {
        // Enterprise Pattern: Graceful Shutdown
        console.log("🛑 Closing Database Connection...");
        await sequelize.close();
        console.log("👋 Done.");
    }
};

linkData();
