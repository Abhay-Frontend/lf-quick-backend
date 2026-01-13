require("dotenv").config();
const fs = require('fs');
const { sequelize } = require("./api/db/dbConfig");
const { encryptText, generateToken } = require("./api/utils/commonFunc");
const roles = require("./api/models/roleModel");
const users = require("./api/models/userModel");
const brands = require("./api/models/brandsModel");
const warehouses = require("./api/models/warehouseModel");
const brandWarehouses = require("./api/models/brandWarehouses");

const seedDatabase = async () => {
    try {
        await sequelize.authenticate();
        console.log("✅ Database Connected.");

        // 1. Seed Roles
        console.log("🌱 Seeding Roles...");
        await roles.findOrCreate({ where: { id: 1 }, defaults: { name: "Admin" } });
        await roles.findOrCreate({ where: { id: 2 }, defaults: { name: "Vendor" } });
        await roles.findOrCreate({ where: { id: 3 }, defaults: { name: "User" } });

        // 2. Seed Admin User
        console.log("🌱 Seeding Admin User...");
        const adminEmail = "admin@lafetch.com";
        const adminPass = "123456"; // Plain text logic will handle this now, or encrypted
        const encryptedPass = encryptText(adminPass);

        const [adminUser] = await users.findOrCreate({
            where: { email: adminEmail },
            defaults: {
                password: encryptedPass,
                roleId: 1, // Admin
                fullName: "Super Admin",
                isActive: true,
                isAccountDeleted: false
            }
        });

        // 3. Seed Brand (Nike)
        console.log("🌱 Seeding Brand...");
        const [nikeBrand] = await brands.findOrCreate({
            where: { name: "Nike" },
            defaults: {
                description: "Just Do It",
                isFeatured: true,
                isActive: true,
                logo: "https://example.com/logo.png",
                video: "https://example.com/video.mp4"
            }
        });

        // 4. Seed Warehouse (Delhi)
        console.log("🌱 Seeding Warehouse...");
        const [delhiHub] = await warehouses.findOrCreate({
            where: { name: "Nike Delhi Hub" },
            defaults: {
                address: "Connaught Place",
                city: "Delhi",
                state: "Delhi",
                postalCode: "110001",
                country: "India",
                type: "quick_commerce",
                isQuickEnabled: true,
                latitude: 28.6304,
                longitude: 77.2177,
                startTime: "09:00:00",
                endTime: "22:00:00",
                isActive: true
            }
        });

        // 5. Link (Skipped in previous iterations but putting commented code for completeness if needed)
        // await brandWarehouses.findOrCreate(...)

        // Generate Token
        const token = generateToken({
            id: adminUser.id,
            fullName: adminUser.fullName,
            email: adminUser.email,
            roleId: adminUser.roleId,
            role: "Admin"
        });

        console.log("\n==================================================");
        console.log("🎉 SEEDING COMPLETE!");
        console.log("==================================================");
        console.log(`Bearer ${token}`);

        fs.writeFileSync('admin_token.txt', token);
        console.log("💾 Token saved to admin_token.txt");

    } catch (err) {
        console.error("❌ Seeding Failed:", err);
        fs.writeFileSync('seed_error.txt', JSON.stringify(err, null, 2));
    } finally {
        process.exit();
    }
};

seedDatabase();
