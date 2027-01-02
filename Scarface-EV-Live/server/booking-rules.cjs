"use strict";

// ========================================
// 1. BOOKING STATUS CONFIGURATION
// ========================================

const BOOKING_STATUS = Object.freeze({
    PENDING: "pending",
    ACCEPTED: "accepted",
    ACTIVE: "active",
    COMPLETED: "completed",
    DECLINED: "declined",
    CANCELLED: "cancelled"
});

const OPEN_STATUSES = [
    "pending",
    "accepted",
    "active"
];

const CLOSED_STATUSES = [
    "completed",
    "declined",
    "cancelled"
];


// ========================================
// 2. CUSTOM ERROR HANDLING
// ========================================

function createError(status, message) {
    const error = new Error(message);
    error.status = status;
    return error;
}


// ========================================
// 3. EMAIL VALIDATION
// ========================================

function validateEmail(email) {

    if (typeof email !== "string") {
        return false;
    }

    return email.length <= 254 &&
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
            email.trim()
        );
}


// ========================================
// 4. OTP VALIDATION
// ========================================

function validateOTP(otp) {
    return /^\d{6}$/.test(String(otp));
}


// ========================================
// 5. LOCATION VALIDATION
// ========================================

function validateLocation(latitude, longitude) {

    return (
        Number.isFinite(latitude) &&
        Number.isFinite(longitude) &&
        latitude >= -85 &&
        latitude <= 85 &&
        longitude >= -180 &&
        longitude <= 180
    );
}


// ========================================
// 6. BOOKING DURATION
// ========================================

function calculateDuration(amount, unit) {

    const value = Number(amount);

    if (!Number.isSafeInteger(value) || value <= 0) {
        throw createError(
            400,
            "Enter a positive whole-number duration."
        );
    }

    let minutes;

    if (unit === "hours") {
        minutes = value * 60;
    } else if (unit === "minutes") {
        minutes = value;
    } else {
        throw createError(
            400,
            "Invalid duration unit."
        );
    }

    if (!Number.isSafeInteger(minutes)) {
        throw createError(
            400,
            "Invalid booking duration."
        );
    }

    return minutes;
}


// ========================================
// 7. BOOKING DATE VALIDATION
// ========================================

function validateBookingDate(value) {

    if (!value) {
        throw createError(
            400,
            "Booking date and time are required."
        );
    }

    const date = new Date(value);

    if (!Number.isFinite(date.getTime())) {
        throw createError(
            400,
            "Invalid booking date."
        );
    }

    if (date.getTime() < Date.now()) {
        throw createError(
            400,
            "Choose a future booking date and time."
        );
    }

    return date.toISOString();
}


// ========================================
// 8. CHARGER AVAILABILITY
// ========================================

function validateCharger(station, customerId) {

    if (!station) {
        throw createError(
            404,
            "Charging station not found."
        );
    }

    if (!station.enabled) {
        throw createError(
            409,
            "Charging station is unavailable."
        );
    }

    if (station.locked_booking_id || station.lock) {
        throw createError(
            409,
            "Charging station is already reserved."
        );
    }

    const ownerId = station.owner_id ?? station.owner;

    if (
        ownerId != null &&
        String(ownerId) === String(customerId)
    ) {
        throw createError(
            400,
            "You cannot book your own charger."
        );
    }

    return true;
}


// ========================================
// 9. CONNECTOR COMPATIBILITY
// ========================================

function normalizeConnector(value) {

    return String(value || "")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");
}

function validateConnector(
    vehicleConnector,
    supportedConnectors
) {

    if (
        !vehicleConnector ||
        !Array.isArray(supportedConnectors)
    ) {
        throw createError(
            400,
            "Connector information is unavailable."
        );
    }

    const selected = normalizeConnector(
        vehicleConnector
    );

    const compatible = supportedConnectors.some(
        connector =>
            normalizeConnector(connector) === selected
    );

    if (!compatible) {
        throw createError(
            400,
            "Vehicle and charger connectors are incompatible."
        );
    }

    return true;
}


// ========================================
// 10. DUPLICATE BOOKING VALIDATION
// ========================================

function hasDuplicateBooking(
    bookings,
    customerId,
    stationId
) {

    return bookings.some(booking => {

        const driver =
            booking.driver_id ?? booking.driver;

        const station =
            booking.station_id ?? booking.station;

        const state =
            booking.status ?? booking.state;

        return (
            String(driver) === String(customerId) &&
            String(station) === String(stationId) &&
            OPEN_STATUSES.includes(state)
        );
    });
}


// ========================================
// 11. BOOKING STATUS TRANSITIONS
// ========================================

const ALLOWED_TRANSITIONS = {

    pending: [
        "accepted",
        "declined",
        "cancelled"
    ],

    accepted: [
        "active",
        "cancelled"
    ],

    active: [
        "completed"
    ],

    completed: [],

    declined: [],

    cancelled: []
};

function validateStatusTransition(
    currentStatus,
    nextStatus
) {

    const allowed =
        ALLOWED_TRANSITIONS[currentStatus] || [];

    if (!allowed.includes(nextStatus)) {

        throw createError(
            409,
            `Invalid transition: ${currentStatus} to ${nextStatus}`
        );
    }

    return true;
}


// ========================================
// 12. BOOKING PERMISSIONS
// ========================================

function validateBookingPermission(
    booking,
    user,
    nextStatus
) {

    if (!user || !user.uid) {
        throw createError(
            401,
            "Authentication required."
        );
    }

    const roles = Array.isArray(user.roles)
        ? user.roles
        : [];

    const isAdmin = roles.includes("admin");

    const isDriver =
        String(booking.driver_id ?? booking.driver)
        === String(user.uid);

    const isHost =
        String(booking.host_id ?? booking.host)
        === String(user.uid);

    switch (nextStatus) {

        case "accepted":
        case "declined":

            if (!isAdmin && !isHost) {
                throw createError(
                    403,
                    "Only the host or admin can perform this action."
                );
            }

            break;

        case "active":

            if (!isDriver) {
                throw createError(
                    403,
                    "Only the customer can start the session."
                );
            }

            break;

        case "completed":
        case "cancelled":

            if (!isAdmin && !isDriver && !isHost) {
                throw createError(
                    403,
                    "Permission denied."
                );
            }

            break;

        default:

            throw createError(
                400,
                "Invalid booking action."
            );
    }

    return true;
}


// ========================================
// 13. CHARGING ENERGY CALCULATION
// ========================================

function calculateRequiredEnergy(
    batteryCapacity,
    currentPercentage,
    targetPercentage
) {

    const capacity = Number(batteryCapacity);
    const current = Number(currentPercentage);
    const target = Number(targetPercentage);

    if (
        !Number.isFinite(capacity) ||
        !Number.isFinite(current) ||
        !Number.isFinite(target) ||
        capacity <= 0 ||
        current < 0 ||
        current >= 100 ||
        target <= current ||
        target > 100
    ) {
        throw createError(
            400,
            "Invalid battery information."
        );
    }

    const energy =
        capacity * (target - current) / 100;

    return Number(energy.toFixed(2));
}


// ========================================
// 14. ESTIMATED CHARGING TIME
// ========================================

function calculateChargingTime(
    requiredEnergy,
    chargerPower
) {

    const energy = Number(requiredEnergy);
    const power = Number(chargerPower);

    if (
        !Number.isFinite(energy) ||
        !Number.isFinite(power) ||
        energy <= 0 ||
        power <= 0
    ) {
        throw createError(
            400,
            "Invalid charging information."
        );
    }

    return Math.ceil((energy / power) * 60);
}


// ========================================
// 15. DISTANCE CALCULATION
// ========================================

function calculateDistance(lat1, lon1, lat2, lon2) {

    if (
        !validateLocation(lat1, lon1) ||
        !validateLocation(lat2, lon2)
    ) {
        throw createError(
            400,
            "Invalid location coordinates."
        );
    }

    const radius = 6371;

    const radians = value =>
        value * Math.PI / 180;

    const latitudeDifference =
        radians(lat2 - lat1);

    const longitudeDifference =
        radians(lon2 - lon1);

    const a =
        Math.sin(latitudeDifference / 2) ** 2 +
        Math.cos(radians(lat1)) *
        Math.cos(radians(lat2)) *
        Math.sin(longitudeDifference / 2) ** 2;

    const distance =
        2 * radius *
        Math.asin(Math.sqrt(Math.min(1, a)));

    return Number(distance.toFixed(2));
}


// ========================================
// 16. ADMIN DASHBOARD STATISTICS
// ========================================

function calculateDashboardStats(
    stations,
    bookings
) {

    const countStatus = status =>
        bookings.filter(booking =>
            (booking.status ?? booking.state)
            === status
        ).length;

    return {

        totalChargers: stations.length,

        availableChargers: stations.filter(
            station =>
                station.enabled &&
                !station.lock &&
                !station.locked_booking_id
        ).length,

        reservedChargers: stations.filter(
            station =>
                station.lock ||
                station.locked_booking_id
        ).length,

        pendingRequests: countStatus("pending"),

        acceptedRequests: countStatus("accepted"),

        activeSessions: countStatus("active"),

        completedBookings: countStatus("completed"),

        cancelledBookings: countStatus("cancelled"),

        declinedBookings: countStatus("declined")
    };
}


// ========================================
// 17. PREVIOUS BOOKINGS
// ========================================

function getPreviousBookings(bookings) {

    return bookings.filter(booking =>
        CLOSED_STATUSES.includes(
            booking.status ?? booking.state
        )
    );
}


// ========================================
// 18. CURRENT BOOKINGS
// ========================================

function getCurrentBookings(bookings) {

    return bookings.filter(booking =>
        OPEN_STATUSES.includes(
            booking.status ?? booking.state
        )
    );
}


// ========================================
// 19. EXPORT ALL FUNCTIONS
// ========================================

module.exports = {

    BOOKING_STATUS,
    OPEN_STATUSES,
    CLOSED_STATUSES,

    createError,
    validateEmail,
    validateOTP,
    validateLocation,
    calculateDuration,
    validateBookingDate,
    validateCharger,
    validateConnector,
    hasDuplicateBooking,
    validateStatusTransition,
    validateBookingPermission,
    calculateRequiredEnergy,
    calculateChargingTime,
    calculateDistance,
    calculateDashboardStats,
    getPreviousBookings,
    getCurrentBookings
};