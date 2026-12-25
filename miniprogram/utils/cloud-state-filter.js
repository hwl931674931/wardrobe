// Pure cloud user_states transient/invalid field sanitizer extracted from utils/cloud.
"use strict";

const INVALID_USER_STATE_KEYS = [
  "aiOutfitMatches",
  "aiOutfitMeta",
  "homeRecommendationMatches",
  "homeRecommendationMeta",
  "homeManualOutfitSelection",
  "travelDay",
  "importedTravelLook",
  "pendingTravelLookImport",
  "travelPlanTargetId",
  "travelPlansCache",
  "weatherCache",
  "weatherForecastCache",
  "weather_cache",
  "weatherData",
  "weatherForecast"
];

function stripInvalidUserStateKeys(stateObj) {
  if (!stateObj || typeof stateObj !== "object" || Array.isArray(stateObj)) {
    return {};
  }
  const copy = JSON.parse(JSON.stringify(stateObj));
  INVALID_USER_STATE_KEYS.forEach((key) => {
    delete copy[key];
  });
  return copy;
}

module.exports = {
  INVALID_USER_STATE_KEYS,
  stripInvalidUserStateKeys
};
