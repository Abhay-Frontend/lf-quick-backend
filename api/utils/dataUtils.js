const otpStartRange = 1000;
const otpEndRange = 9999;

const responseMessages = {
  ACCOUNT_DELETED:
    "Access denied. Your account is no longer active. Please reach out to the administrator for support.",
  PHONE_NOT_EXIST:
    "Phone No. doesn't Exist! Please check your Phone No. and try again!",
  PHONE_ALREADY_EXIST:
    "This phone number is already registered. Please log in instead.",
  OTP_SENT: "OTP has been sent successfully.",
  USER_NOT_EXIST: "Unauthorized! User account doesn't exist.",
  INCOMPLETE_USER_PROFILE:
    "Your profile is incomplete. Please complete your signup to proceed.",
  OTP_VERIFIED: "OTP verified successfully!",
  INCORRECT_OTP: "Incorrect OTP, Please try again!",
  PRODUCT_NOT_EXIST: "Product Doesn't Exist!",
  BANNER_NOT_EXIST: "Banner Doesn't Exist!",
};

const ROLES = Object.freeze({
  ADMIN: 1,
  USER: 3,
  VENDOR: 2,
});

// Allowed domains
const allowedOrigins = [
  "http://localhost:3000",
  "http://localhost:3001",
  "http://13.203.53.202:3000", //web
  "https://la-fetch.com",
  "http://la-fetch.com",
  "https://www.la-fetch.com",
  "http://www.la-fetch.com",
  "https://admin.la-fetch.com",
  "http://65.1.203.229:3000", //admin
];

const scopes = "https://www.googleapis.com/auth/firebase.messaging";

const returnReason = {
  25: "Other",
  26: "Changed my mind",
  27: "Does not fit",
  28: "Size not as expected",
  29: "Item is damaged",
  30: "Received wrong item",
  31: "Parcel damaged on arrival",
  32: "Quality not as expected",
  33: "Missing item or accessories",
  34: "Performance not adequate",
  35: "Not as described",
  36: "Arrived too late",
};

module.exports = {
  otpStartRange,
  otpEndRange,
  responseMessages,
  ROLES,
  allowedOrigins,
  scopes,
  returnReason,
  normalizeCity: (city) => (city ? city.trim().toLowerCase() : ""),
};
