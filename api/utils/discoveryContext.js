const { Op } = require("sequelize");
const warehouse = require("../models/warehouseModel");
const brands = require("../models/brandsModel");
const { normalizeCity } = require("./dataUtils");

/**
 * Discovery Context
 * 
 * Centralized logic to resolve the "Serviceability Scope" for a request.
 * Prevents logic duplication between Brand Discovery, Product Discovery, and Cart Validation.
 * 
 * @param {string} rawCity - The user's requested city.
 * @returns {Promise<Object>} - { city, warehouseIds, brandIds, resolvedAt }
 */
const resolveCityContext = async (rawCity) => {
    const city = normalizeCity(rawCity);
    if (!city) return null;

    // 1. Resolve Warehouses (The "Physical" Scope)
    const warehouses = await warehouse.findAll({
        where: {
            city: { [Op.iLike]: city },
            type: "quick_commerce",
            isQuickEnabled: true,
            isActive: true
        },
        include: [{
            model: brands,
            attributes: ['id'],
            through: { attributes: [] } // Junction table
        }],
        attributes: ['id', 'city']
    });

    if (!warehouses || warehouses.length === 0) {
        return {
            city,
            warehouseIds: [],
            brandIds: [],
            resolvedAt: Date.now(),
            hasService: false
        };
    }

    // 2. Extract IDs
    const warehouseIds = warehouses.map(w => w.id);

    // 3. Resolve Brands (The "Catalog" Scope)
    // We derive available brands from the available warehouses.
    const brandSet = new Set();
    warehouses.forEach(w => {
        if (w.brands) {
            w.brands.forEach(b => brandSet.add(b.id));
        }
    });

    return {
        city,
        warehouseIds: warehouseIds,
        brandIds: Array.from(brandSet),
        resolvedAt: Date.now(),
        hasService: true
    };
};

module.exports = {
    resolveCityContext
};
