const express = require("express");
const router = express.Router();
const upload = require("../middleware/upload");
const {
  getBrands,
  viewBrand,
  makeBrandFeatured,
  brandOnboard,
  editBrand,
  deleteBrand,
  getBrandLinkedWarehouses,
  assignWarehouseToBrand,
  unlinkWarehouseFromBrand,
  updateBrandStatus,
} = require("../controllers/brandController");
const { isAuthorized } = require("../middleware/authMiddleware");

router.get("/brands", getBrands);
router.get("/view-brand/:brandId", viewBrand);
router.patch("/brand/:brandId", isAuthorized, makeBrandFeatured);
router.post(
  "/brand-onboard",
  isAuthorized,
  upload.fields([
    { name: "logo" },
    { name: "video" },
    { name: "PAN" },
    { name: "GST" },
    { name: "incorporationCertificate" },
    { name: "udhyamAadhar" },
    { name: "trademarkCertificate" },
    { name: "authorizedSignatoryIDProof" },
    { name: "qualityAssuranceCertificate" },
  ]),
  brandOnboard
);
router.put(
  "/brand/:brandId",
  isAuthorized,
  upload.fields([
    { name: "logo" },
    { name: "video" },
    { name: "PAN" },
    { name: "GST" },
    { name: "incorporationCertificate" },
    { name: "udhyamAadhar" },
    { name: "trademarkCertificate" },
    { name: "authorizedSignatoryIDProof" },
    { name: "qualityAssuranceCertificate" },
  ]),
  editBrand
);
router.delete("/brand/:brandId", isAuthorized, deleteBrand);

router.patch("/brand-status", isAuthorized, updateBrandStatus);

router.get(
  "/brand-linked-warehouses/:brandId",
  isAuthorized,
  getBrandLinkedWarehouses
);

router.post(
  "/assign-warehouse-to-brand/:brandId",
  isAuthorized,
  assignWarehouseToBrand
);

router.put(
  "/brand/:brandId/unlink-warehouse",
  isAuthorized,
  unlinkWarehouseFromBrand
);

module.exports = router;