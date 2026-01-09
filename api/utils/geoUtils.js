/**
 * Geospatial Utility Module
 * Provides functions for geographical calculations and validation.
 */

// Earth's mean radius in kilometers
const EARTH_RADIUS_KM = 6371;

/**
 * Validates if the provided latitude and longitude are within valid ranges.
 * @param {number} lat - Latitude
 * @param {number} lon - Longitude
 * @returns {boolean} True if valid, false otherwise.
 */
const isValidCoordinate = (lat, lon) => {
    if (typeof lat !== "number" || typeof lon !== "number") return false;
    if (lat < -90 || lat > 90) return false;
    if (lon < -180 || lon > 180) return false;
    return true;
};

/**
 * Converts degrees to radians.
 * @param {number} degrees 
 * @returns {number} Radians
 */
const toRadians = (degrees) => {
    return degrees * (Math.PI / 180);
};

/**
 * Calculates the distance between two geographic points using the Haversine formula.
 * OR throws an error if coordinates are invalid.
 * 
 * NOTE:
 * In the apparel / brand-warehouse model, this utility is NOT used
 * to determine serviceability or eligibility.
 * It may be used for ranking, analytics, ETA estimation, or logging only.
 * 
 * @param {number} lat1 - Latitude of the starting point
 * @param {number} lon1 - Longitude of the starting point
 * @param {number} lat2 - Latitude of the destination point
 * @param {number} lon2 - Longitude of the destination point
 * @returns {number} Distance in kilometers (Raw float, no rounding)
 * @throws {Error} If coordinates are invalid.
 */
const calculateDistance = (lat1, lon1, lat2, lon2) => {
    // 1. Strict Validation (Fail Fast)
    if (!isValidCoordinate(lat1, lon1)) {
        throw new Error(`Invalid starting coordinates: [${lat1}, ${lon1}]`);
    }
    if (!isValidCoordinate(lat2, lon2)) {
        throw new Error(`Invalid destination coordinates: [${lat2}, ${lon2}]`);
    }

    // 2. Optimization: Identical points
    if (lat1 === lat2 && lon1 === lon2) {
        return 0;
    }

    // 3. Haversine Calculation
    const dLat = toRadians(lat2 - lat1);
    const dLon = toRadians(lon2 - lon1);

    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRadians(lat1)) *
        Math.cos(toRadians(lat2)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    // 4. Return raw precision (No rounding)
    return EARTH_RADIUS_KM * c;
};

/**
 * Safe wrapper for calculateDistance.
 * Returns null instead of throwing errors.
 * Use this for non-critical paths (e.g. loops, product listing) where graceful failure is preferred.
 */
const safeCalculateDistance = (lat1, lon1, lat2, lon2) => {
    try {
        return calculateDistance(lat1, lon1, lat2, lon2);
    } catch (error) {
        return null;
    }
};

module.exports = {
    calculateDistance,
    safeCalculateDistance,
    isValidCoordinate
};
