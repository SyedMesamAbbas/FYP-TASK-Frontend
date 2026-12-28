import React, { useEffect, useMemo, useState } from "react";
import TutorLeaveInfo, { isWeeklyDayOff } from "../../components/TutorLeaveInfo";
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TextInput,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StatusBar,
  Platform,
  Switch,
} from "react-native";

import Icon from "react-native-vector-icons/MaterialIcons";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { formatDay, formatSlot, formatTime } from "../utils/formatSlot";
import colors from "../utils/colors";
import {BASE_URL, apiFetch} from "../../config/api";
import {compareSelectionStore, CompareToggleResult, useCompareSelection} from "../../services/compareSelectionStore";
import {LevelSelector} from "../../components/TeachingLevels";
import {AskStudentButton, RecommendedByLine} from "../../components/Recommendations";
import FavouriteHeartButton from "../../components/FavouriteHeartButton";
import ExtendedRadiusBadge from "../../components/ExtendedRadiusBadge";
import { isUrgentTutor } from "../../services/extendedRadiusApi";
import PreviousTutorCard, {
  splitPreviousTutors,
  confirmAddToSchedule,
} from "../../components/PreviousTutorCard";

const PRIMARY_COLOR = colors?.primary || "#1E8E7E";

const DURATION_UNITS = ["Days", "Weeks", "Months"];

const SORT_OPTIONS = [
  { key: "institute", label: "Institute" },
  { key: "feedback", label: "Feedback" },
  { key: "grade", label: "Grade" },
  { key: "fee", label: "Fee" },
];

const StudentFindTutor = ({ navigation, route }) => {
  const params = route?.params || {};
  const compareState = useCompareSelection();

  const {
    courseId,
    courseName,
    userLat,
    userLng,
  } = params;

  useEffect(() => {
    if (courseId) compareSelectionStore.startSession(Number(courseId));
  }, [courseId]);

  useEffect(() => {
    compareSelectionStore.setLevel(level);
  }, [level]);

  const recommendedTutorId = Number(params.recommendedTutorId) || null;
  const recommendedTutorName =
    params.recommendedTutorName || "Recommended tutor";

  // Admin's original course settings, if supplied by previous screen.
  const standardDurationWeeks = Number(
    params.standardDurationWeeks ??
    params.standard_duration_weeks ??
    0
  );

  const standardClassesPerWeek = Number(
    params.standardClassesPerWeek ??
    params.standard_classes_per_week ??
    0
  );

  const hasStandardPlan =
    Number.isInteger(standardDurationWeeks) &&
    standardDurationWeeks > 0 &&
    Number.isInteger(standardClassesPerWeek) &&
    standardClassesPerWeek > 0;

  const originalTotalClasses = hasStandardPlan
    ? standardDurationWeeks * standardClassesPerWeek
    : null;

  // =====================================================
  // STATES
  // =====================================================

  const [tutorsData, setTutorsData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("feedback");
  const [level, setLevel] = useState("Beginner");
  const [urgentSearch, setUrgentSearch] = useState(false);
  const [filtersVisible, setFiltersVisible] = useState(false);
  const emptyFilters = {minRating: "", minFee: "", maxFee: "", minExperience: "", qualification: "", maxDistance: "", labOnly: false};
  const [filters, setFilters] = useState(emptyFilters);
  const [draftFilters, setDraftFilters] = useState(emptyFilters);

  const [selectedTutors, setSelectedTutors] = useState([]);
  const [selectedRequestDay, setSelectedRequestDay] = useState("");
  const [selectedRequestTime, setSelectedRequestTime] = useState("");

  const [requestModal, setRequestModal] = useState(false);
  const [requestLoading, setRequestLoading] = useState(false);

  const [learningMode, setLearningMode] = useState("FullTime");
  const [learningDuration, setLearningDuration] = useState("");
  const [learningDurationUnit, setLearningDurationUnit] =
    useState("Weeks");

  const planType = params.planType;

  // Number of weekly slots each tutor must be selected
  // for (1 / 2 / 4 according to the enrolled course
  // plan). Initialized from the previous screen and
  // refreshed from the search API response.
  const [requiredSlots, setRequiredSlots] = useState(
    Number(params.planClassesPerWeek) > 0
      ? Number(params.planClassesPerWeek)
      : 1
  );

  const [planTypeState, setPlanTypeState] = useState(
    params.planType || "Normal"
  );

  // =====================================================
  // FETCH VISITING TUTORS
  // =====================================================

  useEffect(() => {
    fetchTutors(sortBy);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sortBy, courseId, userLat, userLng, urgentSearch, level]);

  const fetchTutors = async (selectedSort = "feedback") => {
    try {
      setLoading(true);

      if (!courseId || userLat == null || userLng == null) {
        setTutorsData([]);
        Alert.alert(
          "Missing Information",
          "Course or student location is missing."
        );
        return;
      }

      const latitude = Number(userLat);
      const longitude = Number(userLng);

      if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180
      ) {
        setTutorsData([]);
        Alert.alert(
          "Invalid Location",
          "Please provide a valid student location."
        );
        return;
      }

      const token = await AsyncStorage.getItem("token");

      if (!token) {
        setTutorsData([]);
        Alert.alert(
          "Authentication Error",
          "Your session has expired. Please login again."
        );
        return;
      }

      const url =
        `${BASE_URL}/Student/search-by-time-location-visiting-tutor` +
        `?userLat=${encodeURIComponent(latitude)}` +
        `&userLng=${encodeURIComponent(longitude)}` +
        `&courseId=${encodeURIComponent(courseId)}` +
        `&sortBy=${encodeURIComponent(selectedSort)}` +
        `&urgentSearch=${urgentSearch}` +
        `&level=${level}`;

      console.log("SEARCH VISITING TUTORS:", url);

      const response = await apiFetch(url, {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      const responseText = await response.text();

      let data = {};

      try {
        data = responseText ? JSON.parse(responseText) : {};
      } catch {
        data = { message: responseText };
      }

      console.log("SEARCH STATUS:", response.status);
      console.log("SEARCH RESPONSE:", data);

      if (!response.ok) {
        setTutorsData([]);
        Alert.alert(
          "Search Failed",
          data?.message || "Unable to find available tutors."
        );
        return;
      }

      const fetchedTutors = Array.isArray(data?.tutors)
        ? data.tutors
        : [];

      // Keep the existing result set, but put the tutor chosen in Top 5
      // Tutors first so it is visible without changing normal search behavior.
      setTutorsData(
        recommendedTutorId
          ? [...fetchedTutors].sort((a, b) => {
              const aRecommended =
                Number(a?.tutor_id) === recommendedTutorId;
              const bRecommended =
                Number(b?.tutor_id) === recommendedTutorId;
              if (aRecommended === bRecommended) return 0;
              return aRecommended ? -1 : 1;
            })
          : fetchedTutors
      );

      // Plan requirement returned by the backend
      // (authoritative source of truth).

      if (Number(data?.required_slots_per_week) > 0) {
        setRequiredSlots(
          Number(data.required_slots_per_week)
        );
      }

      if (data?.plan_type) {
        setPlanTypeState(data.plan_type);
      }
    } catch (error) {
      console.log("FETCH TUTORS ERROR:", error);
      setTutorsData([]);

      Alert.alert(
        "Connection Error",
        "Unable to connect to the server. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  // =====================================================
  // HELPERS
  // =====================================================

  const getInstitute = (item) =>
    item?.institute || "Institute unavailable";

  const getGrade = (item) => item?.grade || "N/A";

  const getHourlyRate = (item) => {
    const value = Number(item?.hourly_rate ?? 0);
    return Number.isFinite(value) ? value : 0;
  };

  const getRating = (item) => {
    const value = Number(item?.average_rating ?? 0);
    return Number.isFinite(value) ? value : 0;
  };

  const getReviewCount = (item) => {
    const value = Number(item?.total_reviews ?? 0);
    return Number.isFinite(value) ? value : 0;
  };

  const getDistance = (item) => {
    const value = Number(item?.distance_km ?? item?.distance ?? item?.straight_line_distance_km ?? 0);
    return Number.isFinite(value) ? value : 0;
  };

  const getTravelEstimateText = (item) => {
    const raw = item?.travel_time_minutes ?? item?.travelTimeMinutes;
    if (raw === null || raw === undefined || raw === "") {
      return item?.travel_message || item?.travelMessage || "Travel-time estimate unavailable";
    }
    const minutes = Math.max(0, Math.round(Number(raw)));
    if (!Number.isFinite(minutes)) return item?.travel_message || "Travel-time estimate unavailable";
    const duration = minutes < 60
      ? `${minutes} min by car`
      : `${Math.floor(minutes / 60)} hr${minutes % 60 ? ` ${minutes % 60} min` : ""} by car`;
    return item?.travel_status === "estimated_fallback"
      ? `About ${duration} (live route unavailable)`
      : duration;
  };

  const getPreviousTeachers = (item) =>
    Array.isArray(item?.previous_teachers)
      ? item.previous_teachers
      : [];

  const getProgrammingLanguages = (item) =>
    Array.isArray(item?.programming_languages)
      ? item.programming_languages
      : [];

  const isTutorSelected = (tutorId) =>
    selectedTutors.some(
      (tutor) => Number(tutor.tutor_id) === Number(tutorId)
    );

  const getTutorSelectedSlots = (tutorId) => {
    const tutor = selectedTutors.find(
      (tutor) => Number(tutor.tutor_id) === Number(tutorId)
    );

    return tutor?.slots || [];
  };

  const isSlotSelected = (tutorId, day, time) =>
    getTutorSelectedSlots(tutorId).some(
      (slot) =>
        String(slot.day || "").trim() ===
          String(day || "").trim() &&
        String(slot.time || "").trim() ===
          String(time || "").trim()
    );

  const clearSelectedTutors = () => {
    setSelectedTutors([]);
    setSelectedRequestDay("");
    setSelectedRequestTime("");
    setRequestModal(false);
  };

  // Removes a tutor and ALL their selected slots
  // (used by the request modal's remove button).
  const removeTutorCompletely = (tutorId) => {
    const remaining = selectedTutors.filter(
      (tutor) => Number(tutor.tutor_id) !== Number(tutorId)
    );

    setSelectedTutors(remaining);

    setSelectedRequestDay(remaining[0]?.slots?.[0]?.day || "");
    setSelectedRequestTime(remaining[0]?.slots?.[0]?.time || "");
  };


  const resetRequestFields = () => {
    setLearningMode("FullTime");
    setLearningDuration("");
    setLearningDurationUnit("Weeks");
  };

  // =====================================================
  // SELECT / UNSELECT TUTOR
  // =====================================================

  
const toggleTutorSelection = (item) => {
  const tutorId = Number(item?.tutor_id);

  if (!Number.isInteger(tutorId) || tutorId <= 0) {
    Alert.alert("Error", "Invalid tutor selected.");
    return;
  }

  const itemDay = String(item?.day || "").trim();
  const itemTime = String(item?.time || "").trim();

  if (!itemDay || !itemTime) {
    Alert.alert(
      "Invalid Schedule",
      "Tutor day or time is missing."
    );
    return;
  }

  if (item?.is_available === false) {
    Alert.alert(
      "Tutor Unavailable",
      item?.availability_message ||
        "This tutor is unavailable for this slot."
    );
    return;
  }

    if (isWeeklyDayOff(tutorId, itemDay, itemTime)) {
      Alert.alert("Unavailable", "This is the tutor's weekly day off.");
      return;
    }

  const alreadySelected = isTutorSelected(tutorId);

  // =========================================
  // CASE 1: SLOT ALREADY SELECTED -> REMOVE IT
  // =========================================

  if (alreadySelected && isSlotSelected(tutorId, itemDay, itemTime)) {
    const remaining = selectedTutors
      .map((tutor) =>
        Number(tutor.tutor_id) === tutorId
          ? {
              ...tutor,
              slots: tutor.slots.filter(
                (slot) =>
                  String(slot.day || "").trim() !== itemDay ||
                  String(slot.time || "").trim() !== itemTime
              ),
            }
          : tutor
      )
      .filter((tutor) => (tutor.slots || []).length > 0);

    setSelectedTutors(remaining);

    // Keep first tutor schedule for compatibility
    setSelectedRequestDay(remaining[0]?.slots?.[0]?.day || "");
    setSelectedRequestTime(remaining[0]?.slots?.[0]?.time || "");

    if (remaining.length === 0) {
      setRequestModal(false);
    }

    return;
  }

  // ==================================================
  // CASE 2: TUTOR SELECTED, NEW SLOT -> RESPECT PLAN LIMIT
  // ==================================================

  if (alreadySelected) {
    const currentSlots = getTutorSelectedSlots(tutorId);

    if (currentSlots.length >= requiredSlots) {
      Alert.alert(
        "Plan Limit Reached",
        `Your plan allows exactly ${requiredSlots} slot(s) per week for this tutor. Remove a selected slot first to choose a different one.`
      );
      return;
    }

    setSelectedTutors((previous) =>
      previous.map((tutor) =>
        Number(tutor.tutor_id) === tutorId
          ? {
              ...tutor,
              slots: [
                ...tutor.slots,
                { day: itemDay, time: itemTime, in_my_schedule: item?.in_my_schedule !== false },
              ],
            }
          : tutor
      )
    );

    return;
  }

  // ==================================================
  // CASE 3: TUTOR NOT SELECTED YET -> SELECT WITH THIS SLOT
  // ==================================================

  const selectedTutor = {
    tutor_id: tutorId,
    tutor_name: item?.tutor_name || "Tutor",
    location: item?.location || "",
    distance: item?.distance ?? 0,
    tutor_radius: item?.tutor_radius ?? 0,
    institute: item?.institute || "",
    grade: item?.grade || "",
    hourly_rate: item?.hourly_rate ?? 0,
    average_rating: item?.average_rating ?? 0,
    total_reviews: item?.total_reviews ?? 0,
    lab_completed: item?.lab_completed === true,
    previous_teachers: getPreviousTeachers(item),
    programming_languages: getProgrammingLanguages(item),

    // ALL weekly slots selected for this tutor.
    // More slots are added by tapping other slot cards.
    slots: [{ day: itemDay, time: itemTime, in_my_schedule: item?.in_my_schedule !== false }],

    is_available: item?.is_available !== false,
  };

  setSelectedTutors((previous) => {
    const updated = [...previous, selectedTutor];

    // Keep first tutor schedule for compatibility
    setSelectedRequestDay(updated[0]?.slots?.[0]?.day || "");
    setSelectedRequestTime(updated[0]?.slots?.[0]?.time || "");

    return updated;
  });
};


  // =====================================================
  // REQUEST MODAL
  // =====================================================

  
const openRequestModal = () => {
  if (selectedTutors.length === 0) {
    Alert.alert(
      "Select Tutor",
      "Please select at least one tutor."
    );
    return;
  }

  const invalidTutor = selectedTutors.find(
    (tutor) =>
      !tutor.tutor_id ||
      !Array.isArray(tutor.slots) ||
      tutor.slots.length !== requiredSlots ||
      tutor.slots.some(
        (slot) =>
          !String(slot?.day || "").trim() ||
          !String(slot?.time || "").trim()
      )
  );

  if (invalidTutor) {
    Alert.alert(
      "Missing Slots",
      `Your plan requires exactly ${requiredSlots} slot(s) per week for ${invalidTutor.tutor_name || "each tutor"}. Currently selected: ${(invalidTutor.slots || []).length}.`
    );
    return;
  }

  resetRequestFields();
  setRequestModal(true);
};


  const closeRequestModal = () => {
    if (requestLoading) return;

    setRequestModal(false);
    resetRequestFields();
  };

  // =====================================================
  // DATE VALIDATION
  // =====================================================

  const validateStartDate = (dateString) => {
    const value = String(dateString || "").trim();

    const match = value.match(
      /^(\d{4})-(\d{2})-(\d{2})$/
    );

    if (!match) {
      return {
        valid: false,
        message: "Enter date in YYYY-MM-DD format.",
      };
    }

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);

    const parsed = new Date(year, month - 1, day);

    const validCalendarDate =
      parsed.getFullYear() === year &&
      parsed.getMonth() === month - 1 &&
      parsed.getDate() === day;

    if (!validCalendarDate) {
      return {
        valid: false,
        message: "Please enter a valid calendar date.",
      };
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (parsed < today) {
      return {
        valid: false,
        message: "Start date cannot be in the past.",
      };
    }

    return { valid: true, value };
  };

  // =====================================================
  // CREATE REQUEST - MATCHES BACKEND DTO
  // =====================================================

  
const sendRequest = async () => {
  if (requestLoading) return;

  try {
    // STEP 1: Basic validation

    if (!courseId) {
      Alert.alert("Validation Error", "Course is not selected.");
      return;
    }

    if (selectedTutors.length === 0) {
      Alert.alert("Validation Error", "Select at least one tutor.");
      return;
    }

    // STEP 2: Validate individual tutor schedules
    // (each tutor must carry exactly the number of
    // weekly slots required by the enrolled plan)

    const invalidTutor = selectedTutors.find(
      (tutor) =>
        !Number.isInteger(Number(tutor.tutor_id)) ||
        Number(tutor.tutor_id) <= 0 ||
        !Array.isArray(tutor.slots) ||
        tutor.slots.length !== requiredSlots ||
        tutor.slots.some(
          (slot) =>
            !String(slot?.day || "").trim() ||
            !String(slot?.time || "").trim()
        )
    );

    if (invalidTutor) {
      Alert.alert(
        "Invalid Schedule",
        `Exactly ${requiredSlots} slot(s) per week are required for ${invalidTutor.tutor_name || "a selected tutor"}.`
      );
      return;
    }

    // STEP 3: Learning mode

    if (
      learningMode !== "FullTime" &&
      learningMode !== "SpecificTime"
    ) {
      Alert.alert("Validation Error", "Invalid learning mode.");
      return;
    }

    // STEP 4: Learning duration

    let durationValue = null;
    let durationUnitValue = null;

    if (learningMode === "SpecificTime") {
      const parsedDuration = Number(
        String(learningDuration).trim()
      );

      if (
        !String(learningDuration).trim() ||
        !Number.isFinite(parsedDuration) ||
        parsedDuration <= 0
      ) {
        Alert.alert(
          "Invalid Duration",
          "Enter a duration greater than zero."
        );
        return;
      }

      durationValue = parsedDuration;
      durationUnitValue = learningDurationUnit;
    }

    // STEP 5: Individual tutor requests
    // Preserve selected order because backend creates tutor sequence
    // according to the order of tutor_requests.

    const tutorRequests = [];
    const uniqueTutorIds = new Set();

    for (const tutor of selectedTutors) {
      const tutorId = Number(tutor.tutor_id);

      if (!Number.isInteger(tutorId) || tutorId <= 0) {
        Alert.alert(
          "Validation Error",
          "Invalid tutor selected."
        );
        return;
      }

      if (uniqueTutorIds.has(tutorId)) {
        Alert.alert(
          "Duplicate Tutor",
          "A tutor cannot be selected more than once."
        );
        return;
      }

      uniqueTutorIds.add(tutorId);

      tutorRequests.push({
        tutor_id: tutorId,

        // Primary slot = first selected slot
        day: String(tutor.slots[0].day).trim(),
        time: String(tutor.slots[0].time).trim(),

        // ALL weekly slots selected for this tutor
        slots: tutor.slots.map((slot) => ({
          day: String(slot.day).trim(),
          time: String(slot.time).trim(),
        })),

        // Only previous tutors offer slots outside the schedule.
        add_to_schedule: tutor.slots.some(
          (slot) => slot.in_my_schedule === false
        ),
      });
    }

    if (tutorRequests.length === 0) {
      Alert.alert(
        "Validation Error",
        "No valid tutor selected."
      );
      return;
    }

    // The backend obtains the saved plan from the enrollment.

    if (!(await confirmAddToSchedule(selectedTutors))) return;

    // STEP 9: EXACT REQUEST BODY
    // Matches the new CreateRequestDto.

    const requestBody = {
      course_id: Number(courseId),
      level,

      // Every tutor has an individual day and time
      tutor_requests: tutorRequests,

      learning_mode: learningMode,
      learning_duration: durationValue,
      learning_duration_unit: durationUnitValue,

    };

    console.log(
      "CREATE REQUEST BODY:",
      JSON.stringify(requestBody, null, 2)
    );

    // STEP 10: Authentication

    const token = await AsyncStorage.getItem("token");

    if (!token) {
      Alert.alert(
        "Authentication Error",
        "Your login session has expired. Please login again."
      );
      return;
    }

    // STEP 11: API CALL

    setRequestLoading(true);

    const response = await apiFetch(
      `${BASE_URL}/Student/create-request`,
      {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(requestBody),
      }
    );

    const responseText = await response.text();

    let data = {};

    try {
      data = responseText
        ? JSON.parse(responseText)
        : {};
    } catch {
      data = {
        message: responseText || "Unknown server response.",
      };
    }

    console.log("CREATE REQUEST STATUS:", response.status);

    console.log(
      "CREATE REQUEST RESPONSE:",
      JSON.stringify(data, null, 2)
    );

    // STEP 12: SUCCESS RESPONSE

    if (response.ok && data?.success === true) {
      let successMessage =
        data?.message || "Tutor request created successfully.";

      successMessage +=
        `\n\nRequest Group ID: ${data?.request_group_id ?? "N/A"}`;

      successMessage +=
        `\nRequest ID: ${data?.request_id ?? "N/A"}`;

      successMessage +=
        `\nCourse Plan ID: ${data?.plan_id ?? "N/A"}`;

      successMessage +=
        `\n\nTotal Tutors: ${data?.total_tutors ?? tutorRequests.length}`;

      successMessage +=
        `\nCurrent Tutor: #${data?.current_tutor_id ?? "N/A"}`;

      successMessage +=
        `\nTutor Sequence: ${data?.current_tutor_sequence ?? 1}`;

      successMessage +=
        `\nPlan Type: ${data?.plan_type ?? planType}`;

      successMessage +=
        `\n\nOriginal Duration: ${data?.original_duration_weeks ?? "N/A"} weeks`;

      successMessage +=
        `\nOriginal Classes/Week: ${data?.original_classes_per_week ?? "N/A"}`;

      successMessage +=
        `\nRequested Duration: ${data?.requested_duration_weeks ?? "N/A"} weeks`;

      successMessage +=
        `\nRequested Classes/Week: ${data?.requested_classes_per_week ?? "N/A"}`;

      successMessage +=
        `\nTotal Classes: ${data?.total_classes ?? "N/A"}`;

      successMessage +=
        `\nStart Date: ${data?.start_date ?? "N/A"}`;

      // Show each tutor's individual schedule

      const returnedTutorRequests = Array.isArray(data?.tutor_requests)
        ? data.tutor_requests
        : [];

      if (returnedTutorRequests.length > 0) {
        successMessage += "\n\nSelected Tutor Schedules:";

        returnedTutorRequests.forEach((tutor, index) => {
          successMessage +=
            `\n\n${index + 1}. Tutor #${tutor.tutor_id}` +
            `\nDay: ${formatDay(tutor.day)}` +
            `\nTime: ${formatTime(tutor.time)}` +
            `\nStatus: ${tutor.status}`;

          if (Array.isArray(tutor.slots)) {
            tutor.slots.forEach((slot, slotIndex) => {
              successMessage +=
                `\nSlot ${slotIndex + 1}: ${formatSlot(slot.day, slot.time)}`;
            });
          }
        });
      }

      if (data?.response_deadline) {
        successMessage +=
          "\n\nThe first selected tutor has 2 minutes to accept your request.";
      }

      // Clear screen selection only after successful request.

      setRequestModal(false);
      clearSelectedTutors();
      resetRequestFields();

      Alert.alert(
        "Request Sent Successfully",
        successMessage,
        [
          {
            text: "OK",
            onPress: () => {
              // Keep user on this screen.
              // Refresh tutor availability.
              fetchTutors(sortBy);
            },
          },
        ]
      );

      return;
    }

    // STEP 13: BACKEND VALIDATION ERRORS

    const serverMessage =
      data?.message ||
      data?.error ||
      data?.title ||
      data?.detail ||
      `Server returned HTTP ${response.status}.`;

    let extraMessage = "";

    if (data?.request_group_id) {
      extraMessage +=
        `\n\nExisting Request Group ID: ${data.request_group_id}`;
    }

    if (
      Array.isArray(data?.missing_tutor_ids) &&
      data.missing_tutor_ids.length > 0
    ) {
      extraMessage +=
        `\n\nMissing Tutor IDs: ${data.missing_tutor_ids.join(", ")}`;
    }

    if (
      Array.isArray(data?.duplicate_tutor_ids) &&
      data.duplicate_tutor_ids.length > 0
    ) {
      extraMessage +=
        `\n\nDuplicate Tutor IDs: ${data.duplicate_tutor_ids.join(", ")}`;
    }

    if (data?.original_total_classes != null) {
      extraMessage +=
        `\n\nOriginal Total Classes: ${data.original_total_classes}`;
    }

    if (data?.requested_total_classes != null) {
      extraMessage +=
        `\nRequested Total Classes: ${data.requested_total_classes}`;
    }

    if (data?.error) {
      extraMessage += `\n\nDetails: ${data.error}`;
    }

    Alert.alert(
      `Request Failed (${response.status})`,
      serverMessage + extraMessage
    );
  } catch (error) {
    console.log("CREATE REQUEST ERROR:", error);

    Alert.alert(
      "Request Failed",
      error?.message || "Unable to connect to the server."
    );
  } finally {
    setRequestLoading(false);
  }
};


  // =====================================================
  // FLATTEN TUTOR RESPONSE
  // =====================================================

  const flattenedTutors = useMemo(() => {
    return tutorsData.flatMap((tutor) => {
      const slots = Array.isArray(tutor?.common_slots)
        ? tutor.common_slots
        : [];

      const information = {
        tutor_id: tutor?.tutor_id,
        tutor_name: tutor?.tutor_name,
        location: tutor?.location,
        distance: tutor?.distance,
        distance_km: tutor?.distance_km,
        straight_line_distance_km: tutor?.straight_line_distance_km,
        travel_time_minutes: tutor?.travel_time_minutes,
        travel_mode: tutor?.travel_mode,
        travel_status: tutor?.travel_status,
        travel_message: tutor?.travel_message,
        tutor_radius: tutor?.tutor_radius,
        qualification: tutor?.qualification ?? tutor?.tutor_qualification ?? "",
        experience: tutor?.experience ?? tutor?.experience_years ?? "",
        institute: tutor?.institute,
        grade: tutor?.grade,
        hourly_rate: tutor?.hourly_rate,
        average_rating: tutor?.average_rating,
        total_reviews: tutor?.total_reviews,
        lab_completed: tutor?.lab_completed === true,
        previous_teachers: getPreviousTeachers(tutor),
        programming_languages: getProgrammingLanguages(tutor),
        is_previous_tutor: tutor?.is_previous_tutor === true,
        my_rating: tutor?.my_rating,
        my_rated_course: tutor?.my_rated_course,
        recommended_by: tutor?.recommended_by || [],
        is_urgent_tutor: tutor?.is_urgent_tutor,
        urgent_label: tutor?.urgent_label,
        fee_multiplier: tutor?.fee_multiplier,
      };

      if (slots.length === 0) {
        return [{
          ...information,
          id: `tutor-${tutor?.tutor_id}`,
          day: "",
          time: "",
          is_available: false,
          availability_message: "No common schedule available.",
        }];
      }

      return slots.map((slot, index) => ({
        ...information,
        id: `${tutor?.tutor_id}-${slot?.day}-${slot?.time}-${index}`,
        day: slot?.day || "",
        time: slot?.time || "",
        is_available: slot?.is_available !== false,
        availability_message: slot?.availability_message || "",
        request_type: slot?.request_type || "",
        class_date: slot?.class_date || null,
        in_my_schedule: slot?.in_my_schedule !== false,
      }));
    });
  }, [tutorsData]);

  // =====================================================
  // SEARCH FILTER
  // =====================================================

  const filteredTutors = useMemo(() => {
    const searchText = String(search || "")
      .trim()
      .toLowerCase();

    return flattenedTutors.filter((item) => {
      const basicMatch = [
        item?.tutor_name,
        item?.institute,
        item?.grade,
      ].some((value) =>
        String(value || "").toLowerCase().includes(searchText)
      );

      const teacherMatch = getPreviousTeachers(item).some(
        (teacher) =>
          [
            teacher?.teacher_name,
            teacher?.institute,
            teacher?.course_id,
            teacher?.study_year,
            teacher?.description,
          ].some((value) =>
            String(value || "").toLowerCase().includes(searchText)
          )
      );

      const languageMatch = getProgrammingLanguages(item).some(
        (language) =>
          String(language?.language_name || "")
            .toLowerCase()
            .includes(searchText)
      );

      const matchesSearch = !searchText || basicMatch || teacherMatch || languageMatch;
      const numeric = (value) => value === "" ? null : Number(value);
      const rating = Number(item?.average_rating ?? 0);
      const fee = Number(item?.hourly_rate ?? 0);
      const experience = Number.parseFloat(String(item?.experience ?? item?.experience_years ?? "").replace(",", "."));
      const distance = Number(item?.distance_km ?? item?.distance);
      const qualificationQuery = String(filters.qualification || "").trim().toLowerCase();
      const qualificationValue = String(item?.qualification ?? item?.tutor_qualification ?? "").trim().toLowerCase();
      const qualificationMatch = !qualificationQuery || qualificationValue.includes(qualificationQuery);
      const labMatch = !filters.labOnly || item?.lab_completed === true || String(item?.lab_completed).toLowerCase() === "true";
      return matchesSearch && qualificationMatch && labMatch &&
        (numeric(filters.minRating) == null || rating >= numeric(filters.minRating)) &&
        (numeric(filters.minFee) == null || fee >= numeric(filters.minFee)) &&
        (numeric(filters.maxFee) == null || fee <= numeric(filters.maxFee)) &&
        (numeric(filters.minExperience) == null || experience >= numeric(filters.minExperience)) &&
        (numeric(filters.maxDistance) == null || (Number.isFinite(distance) && distance <= numeric(filters.maxDistance)));
    });
  }, [flattenedTutors, search, filters]);

  const { previous: previousTutors, others: otherTutors } =
    splitPreviousTutors(filteredTutors);

  const previousTutorsSection = previousTutors.length > 0 && (
    <View>
      <Text style={[styles.sectionTitle, { marginBottom: 8 }]}>
        Your previous tutors
      </Text>
      {previousTutors.map((rows) => (
        <PreviousTutorCard
          courseName={courseName}
          key={rows[0].tutor_id}
          rows={rows}
          requiredSlots={requiredSlots}
          selectedCount={getTutorSelectedSlots(rows[0].tutor_id).length}
          isSlotSelected={(slot) =>
            isSlotSelected(slot.tutor_id, slot.day, slot.time)
          }
          onToggleSlot={toggleTutorSelection}
          onToggleCompare={toggleCompare}
        />
      ))}
      {otherTutors.length > 0 && (
        <Text style={[styles.sectionTitle, { marginBottom: 8 }]}>
          Other tutors
        </Text>
      )}
    </View>
  );

  // =====================================================
  // RENDER PREVIOUS TEACHERS
  // =====================================================

  const renderPreviousTeachers = (item) => {
    const teachers = getPreviousTeachers(item);

    return (
      <View style={styles.extraSection}>
        <View style={styles.sectionHeading}>
          <Icon name="person-search" size={18} color={PRIMARY_COLOR} />
          <Text style={styles.sectionTitle}>
            Previously Studied Under
          </Text>
        </View>

        {teachers.length > 0 ? (
          teachers.map((teacher, index) => (
            <View
              key={`${teacher?.previous_teacher_id || index}-${index}`}
              style={styles.teacherItem}
            >
              <Icon name="school" size={17} color={PRIMARY_COLOR} />

              <View style={{ flex: 1, marginLeft: 9 }}>
                <Text style={styles.teacherName}>
                  {teacher?.teacher_name || "Teacher unavailable"}
                </Text>

                {!!teacher?.institute && (
                  <Text style={styles.smallText}>
                    Institute: {teacher.institute}
                  </Text>
                )}

                {!!teacher?.course_id && (
                  <Text style={styles.smallText}>
                    Course ID: {teacher.course_id}
                  </Text>
                )}

                {!!teacher?.study_year && (
                  <Text style={styles.smallText}>
                    Study Year: {teacher.study_year}
                  </Text>
                )}

                {!!teacher?.description && (
                  <Text style={styles.smallText}>
                    {teacher.description}
                  </Text>
                )}
              </View>
            </View>
          ))
        ) : (
          <Text style={styles.mutedText}>
            No previous teacher information provided.
          </Text>
        )}
      </View>
    );
  };

  // =====================================================
  // RENDER PROGRAMMING LANGUAGES
  // =====================================================

  const renderProgrammingLanguages = (item) => {
    const languages = getProgrammingLanguages(item);

    return (
      <View style={styles.extraSection}>
        <View style={styles.sectionHeading}>
          <Icon name="code" size={18} color={PRIMARY_COLOR} />
          <Text style={styles.sectionTitle}>
            Programming Languages
          </Text>
        </View>

        {languages.length > 0 ? (
          <View style={styles.chipContainer}>
            {languages.map((language, index) => (
              <View
                key={`${language?.language_id || index}-${index}`}
                style={styles.chip}
              >
                <Text style={styles.chipText}>
                  {language?.language_name || "Unknown"}
                </Text>
              </View>
            ))}
          </View>
        ) : (
          <Text style={styles.mutedText}>
            No programming languages provided.
          </Text>
        )}
      </View>
    );
  };

  // =====================================================
  // RENDER LAB STATUS
  // =====================================================

  const renderLabStatus = (item) => {
    const completed = item?.lab_completed === true;

    return (
      <View style={styles.extraSection}>
        <View style={styles.sectionHeading}>
          <Icon name="science" size={18} color={PRIMARY_COLOR} />
          <Text style={styles.sectionTitle}>Course Lab Status</Text>
        </View>

        <View
          style={[
            styles.labBadge,
            {
              backgroundColor: completed ? "#DCFCE7" : "#FEF3C7",
            },
          ]}
        >
          <Icon
            name={completed ? "check-circle" : "info-outline"}
            size={17}
            color={completed ? "#15803D" : "#B45309"}
          />

          <Text
            style={{
              marginLeft: 7,
              fontSize: 12,
              fontWeight: "700",
              color: completed ? "#15803D" : "#B45309",
            }}
          >
            {completed
              ? "Lab Attended / Completed"
              : "Lab Not Completed"}
          </Text>
        </View>
      </View>
    );
  };

  // =====================================================
  // RENDER SORT BUTTON
  // =====================================================

  const renderSortButton = (option) => {
    const active = sortBy === option.key;

    return (
      <TouchableOpacity
        key={option.key}
        style={[
          styles.sortButton,
          active && styles.sortButtonActive,
        ]}
        onPress={() => setSortBy(option.key)}
      >
        <Text
          style={[
            styles.sortButtonText,
            active && styles.sortButtonTextActive,
          ]}
        >
          {option.label}
        </Text>
      </TouchableOpacity>
    );
  };

  const compareSelectedBookingTutors = () => {
    if (selectedTutors.length < 2) {
      Alert.alert("Select at least two tutors", "Select two tutor slots first, then tap Compare.");
      return;
    }
    const count = compareSelectionStore.replaceSelection(selectedTutors, Number(courseId));
    if (selectedTutors.length > 3) {
      Alert.alert("Compare limit", `Comparing the first ${count} selected tutors (maximum 3).`);
    }
    navigation.navigate("CompareTutors");
  };

  const toggleCompare = (item) => {
    const tutorId = Number(item?.tutor_id ?? item?.tutorId ?? item?.id);
    if (!tutorId || !courseId) {
      Alert.alert("Cannot compare", "Tutor or course information is missing.");
      return;
    }
    const result = compareSelectionStore.toggle(tutorId, {
      ...item,
      tutorId,
      tutorName: item?.tutor_name ?? item?.tutorName ?? item?.name,
    });
    if (result === CompareToggleResult.LIMIT_REACHED) {
      Alert.alert("Limit reached", "You can compare up to 3 tutors.");
    }
  };

  // =====================================================
  // RENDER TUTOR CARD
  // =====================================================

  const renderTutor = ({ item }) => {
    const unavailable = item?.is_available === false;
    const recommended =
      Number(item?.tutor_id) === Number(recommendedTutorId);
    const selected = isTutorSelected(item?.tutor_id);

    const tutorSelectedSlots = getTutorSelectedSlots(
      item?.tutor_id
    );

    const slotSelected = isSlotSelected(
      item?.tutor_id,
      item?.day,
      item?.time
    );

    return (
      <View
        style={[
          styles.card,
          selected && styles.cardSelected,
          recommended && styles.recommendedCard,
        ]}
      >
        {recommended && (
          <View style={styles.recommendedBadge}>
            <Text style={styles.recommendedBadgeText}>Top pick</Text>
          </View>
        )}

        <View style={styles.cardHeader}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {item?.tutor_name
                ? item.tutor_name.charAt(0).toUpperCase()
                : "T"}
            </Text>
          </View>

          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.tutorName}>
              {item?.tutor_name || "Tutor"}
            </Text>

            <View style={styles.ratingRow}>
              <Icon name="star" size={16} color="#F59E0B" />
              <Text style={styles.ratingText}>
                {getRating(item).toFixed(1)}
              </Text>
              <Text style={styles.mutedText}>
                ({getReviewCount(item)} reviews)
              </Text>
            </View>
            <RecommendedByLine list={item?.recommended_by} courseName={courseName} />
          </View>

          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <FavouriteHeartButton
              tutorId={item?.tutor_id}
              tutorName={item?.tutor_name}
            />
            <Icon
              name={slotSelected ? "check-circle" : "radio-button-unchecked"}
              size={25}
              color={slotSelected ? PRIMARY_COLOR : "#CBD5E1"}
            />
          </View>
        </View>

        <TouchableOpacity
          onPress={() => toggleCompare(item)}
          style={{paddingVertical: 10, paddingHorizontal: 4}}
          accessibilityRole="button"
          accessibilityLabel={compareSelectionStore.contains(item?.tutor_id) ? "Remove tutor from comparison" : "Add tutor to comparison"}
        >
          <Text style={{color: PRIMARY_COLOR, fontWeight: "700"}}>
            {compareSelectionStore.contains(item?.tutor_id)
              ? `✓ Added to compare (${compareSelectionStore.positionOf(item?.tutor_id)})`
              : `＋ Compare (${compareState.tutorIds.length}/3)`}
          </Text>
        </TouchableOpacity>

        <View style={styles.infoRow}>
          <Icon name="school" size={16} color="#64748B" />
          <Text style={styles.infoText}>
            {getInstitute(item)}
          </Text>
        </View>

        <View style={styles.infoRow}>
          <Icon name="grade" size={16} color="#64748B" />
          <Text style={styles.infoText}>
            Grade: {getGrade(item)}
          </Text>
        </View>

        <View style={styles.infoRow}>
          <Icon name="payments" size={16} color={PRIMARY_COLOR} />
          <Text style={styles.feeText}>
            Rs. {getHourlyRate(item)} / hour
          </Text>
        </View>

        {isUrgentTutor(item) && (
          <View style={styles.infoRow}>
            <ExtendedRadiusBadge tutor={item} />
          </View>
        )}

        <View style={styles.infoRow}>
          <Icon name="place" size={16} color="#64748B" />
          <Text style={styles.infoText}>
            {item?.location || "Location unavailable"}
          </Text>
        </View>

        <View style={styles.infoRow}>
          <Icon name="near-me" size={16} color="#64748B" />
          <Text style={styles.infoText}>
            {getDistance(item).toFixed(2)} km away
          </Text>
        </View>

        <View style={styles.infoRow}>
          <Icon name="directions-car" size={16} color={PRIMARY_COLOR} />
          <Text style={styles.infoText}>
            Estimated travel time: {getTravelEstimateText(item)}
          </Text>
        </View>

        {renderLabStatus(item)}
        {renderPreviousTeachers(item)}
        {renderProgrammingLanguages(item)}

        {selected && (
          <View style={styles.planProgressRow}>
            <Icon
              name="event-available"
              size={16}
              color={PRIMARY_COLOR}
            />

            <Text style={styles.planProgressText}>
              Selected slots: {tutorSelectedSlots.length} /{" "}
              {requiredSlots} per week
            </Text>
          </View>
        )}

        <View
          style={[
            styles.slotCard,
            {
              backgroundColor: unavailable ? "#FFFBEB" : "#F0FDF4",
              borderColor: unavailable ? "#FDE68A" : "#BBF7D0",
            },
            slotSelected && styles.slotCardSelected,
          ]}
        >
          <View style={styles.infoRow}>
            <Icon
              name={unavailable ? "cancel" : "check-circle"}
              size={18}
              color={unavailable ? "#B45309" : "#15803D"}
            />

            <Text
              style={{
                fontSize: 13,
                fontWeight: "700",
                color: unavailable ? "#B45309" : "#15803D",
              }}
            >
              {unavailable ? "Slot Unavailable" : "Available Slot"}
            </Text>
          </View>

          <View style={styles.infoRow}>
            <Icon name="event" size={16} color="#475569" />
            <Text style={styles.infoText}>
              {formatDay(item?.day) || "Day unavailable"}
            </Text>
          </View>

          <View style={styles.infoRow}>
            <Icon name="schedule" size={16} color="#475569" />
            <Text style={styles.infoText}>
              {formatTime(item?.time) || "Time unavailable"}
            </Text>
          </View>

          <TutorLeaveInfo tutorId={item?.tutor_id} day={item?.day} time={item?.time} />

          {unavailable && (
            <Text style={styles.warningText}>
              {item?.availability_message ||
                "Tutor unavailable for this slot."}
            </Text>
          )}
        </View>

        <TouchableOpacity
          style={[
            styles.mainButton,
            slotSelected && { backgroundColor: "#15803D" },
            unavailable && { opacity: 0.5 },
          ]}
          disabled={unavailable}
          onPress={() => toggleTutorSelection(item)}
        >
          <Icon
            name={slotSelected ? "check-circle" : "add-circle-outline"}
            size={19}
            color="#FFFFFF"
          />

          <Text style={styles.mainButtonText}>
            {slotSelected
              ? "Slot Selected (tap to remove)"
              : selected
              ? `Add Slot (${tutorSelectedSlots.length}/${requiredSlots})`
              : "Select Slot"}
          </Text>
        </TouchableOpacity>
      </View>
    );
  };

  // =====================================================
  // MAIN UI
  // =====================================================

  // Everything under the top bar scrolls together with the tutor cards.
  const listHeader = (
    <View>
      <View style={styles.listHeaderBleed}>
        {/* SEARCH */}

        <View style={styles.searchContainer}>
          <Icon name="search" size={20} color="#94A3B8" />

          <TextInput
            placeholder="Search tutor, teacher, institute..."
            placeholderTextColor="#94A3B8"
            value={search}
            onChangeText={setSearch}
            style={styles.searchInput}
          />

          {search.length > 0 && (
            <TouchableOpacity onPress={() => setSearch("")}>
              <Icon name="close" size={19} color="#94A3B8" />
            </TouchableOpacity>
          )}
        </View>

        {/* SORT */}

        <View style={styles.sortSection}>
          <Text style={styles.sortLabel}>Sort by:</Text>

          <View style={styles.sortRow}>
            {SORT_OPTIONS.map(renderSortButton)}
          </View>
          <TouchableOpacity onPress={() => {setDraftFilters({...filters}); setFiltersVisible(true);}} style={{alignSelf: "flex-start", marginTop: 8, paddingVertical: 7, paddingHorizontal: 11, borderRadius: 8, backgroundColor: "#E6F4F1"}}>
            <Text style={{color: PRIMARY_COLOR, fontWeight: "700"}}>Advanced filters</Text>
          </TouchableOpacity>
        </View>

        {compareState.tutorIds.length > 0 && (
          <View style={{marginHorizontal: 14, marginBottom: 10, padding: 12, borderRadius: 12, backgroundColor: "#E8F5F2", flexDirection: "row", alignItems: "center", justifyContent: "space-between"}}>
            <Text style={{flex: 1, color: "#24534C", fontWeight: "700"}}>{compareState.tutorIds.length} of 2–3 tutors marked to compare</Text>
            <TouchableOpacity disabled={compareState.tutorIds.length < 2} onPress={() => navigation.navigate("CompareTutors")} style={{paddingHorizontal: 14, paddingVertical: 9, borderRadius: 9, backgroundColor: compareState.tutorIds.length < 2 ? "#AABBB7" : PRIMARY_COLOR}}>
              <Text style={{color: "white", fontWeight: "800"}}>{compareState.tutorIds.length < 2 ? "Add one more" : "Compare now"}</Text>
            </TouchableOpacity>
          </View>
        )}

        {recommendedTutorId ? (
          <View style={styles.recommendationBanner}>
            <Icon name="star" size={19} color="#F59E0B" />
            <View style={{ flex: 1, marginLeft: 8 }}>
              <Text style={styles.recommendationTitle}>
                Recommended: {recommendedTutorName}
              </Text>
              <Text style={styles.recommendationText}>
                This tutor is shown first. Tap an available slot to select them,
                then continue with the existing enrollment request.
              </Text>
            </View>
          </View>
        ) : null}

        {/* PLAN REQUIREMENT BANNER */}

        <View style={styles.planBanner}>
          <Icon name="info-outline" size={18} color={PRIMARY_COLOR} />

          <View style={{ flex: 1, marginLeft: 8 }}>
            <Text style={styles.planBannerTitle}>
              {planTypeState === "Accelerated"
                ? "Fast Track Plan"
                : "Normal Plan"}{" "}
              · select {requiredSlots} slot
              {requiredSlots > 1 ? "s" : ""} per tutor
            </Text>

            <Text style={styles.planBannerText}>
              Only tutors with at least {requiredSlots} common free weekly
              slot{requiredSlots > 1 ? "s" : ""} are shown. Tap{" "}
              {requiredSlots} common slot{requiredSlots > 1 ? "s" : ""} on a
              tutor card to build the weekly schedule, then send the request.
            </Text>
          </View>
        </View>

  {/* SEARCH URGENT TUTOR (Extended Teaching Radius) */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            backgroundColor: urgentSearch ? "#FFF7ED" : "#FFFFFF",
            borderWidth: 1,
            borderColor: urgentSearch ? "#EA580C" : "#E2E8F0",
            borderRadius: 12,
            paddingHorizontal: 14,
            paddingVertical: 10,
            marginHorizontal: 14,
            marginBottom: 10,
          }}
        >
          <Icon name="bolt" size={22} color={urgentSearch ? "#EA580C" : "#94A3B8"} />
          <View style={{ flex: 1, marginHorizontal: 10 }}>
            <Text style={{ fontSize: 14, fontWeight: "800", color: "#0F172A" }}>
              Search Urgent Tutor
            </Text>
            <Text style={{ fontSize: 11.5, color: "#64748B", marginTop: 2 }}>
              {urgentSearch
                ? `${tutorsData.filter(isUrgentTutor).length} tutor(s) teach you through their extended radius — Urgent Tutor / Double Fee applies outside their normal radius.`
                : "Also show tutors who teach outside their normal radius (double fee)."}
            </Text>
          </View>
          <Switch
            value={urgentSearch}
            onValueChange={setUrgentSearch}
            trackColor={{ false: "#D8D8D8", true: "#EA580C" }}
            thumbColor="#FFFFFF"
          />
        </View>

        <AskStudentButton courseId={courseId} courseName={courseName} />

        {/* TEACHING LEVEL */}
        <LevelSelector
          value={level}
          onChange={next => {
            // Slots chosen at another level are dropped.
            if (loading || next === level) return;
            clearSelectedTutors();
            setLevel(next);
          }}
        />

      </View>
      {!loading && (
        <View>
          {previousTutorsSection}
        </View>
      )}
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor="#F8FAFC"
      />

      {/* HEADER */}

      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Icon name="arrow-back" size={22} color="#0F172A" />
        </TouchableOpacity>

        <View style={{ flex: 1, alignItems: "center" }}>
          <Text style={styles.headerSubtitle}>
            TUTOR DISCOVERY
          </Text>

          <Text style={styles.headerTitle} numberOfLines={1}>
            {courseName || "Available Tutors"}
          </Text>
        </View>

        <TouchableOpacity
          disabled={compareState.tutorIds.length < 2}
          onPress={() => navigation.navigate("CompareTutors")}
          style={{paddingHorizontal: 8, paddingVertical: 9, opacity: compareState.tutorIds.length < 2 ? 0.45 : 1}}
          accessibilityRole="button"
          accessibilityLabel={`Compare ${compareState.tutorIds.length} selected tutors`}
        >
          <Text style={{color: PRIMARY_COLOR, fontWeight: "800", fontSize: 12}}>
            Compare {compareState.tutorIds.length}
          </Text>
        </TouchableOpacity>
      </View>

      {/* TUTOR LIST */}
      <FlatList
        data={loading ? [] : otherTutors}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderTutor}
        extraData={selectedTutors}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={
          loading ? (
            <View style={[styles.centerContainer, styles.listLoading]}>
              <ActivityIndicator size="large" color={PRIMARY_COLOR} />
              <Text style={styles.mutedText}>Finding tutors nearby...</Text>
            </View>
          ) : previousTutors.length > 0 ? null : (
            <View style={styles.emptyContainer}>
              <Icon name="search-off" size={42} color="#94A3B8" />
              <Text style={styles.emptyTitle}>
                No Tutors Available
              </Text>
              <Text style={styles.mutedText}>
                Try changing your search or sort option.
              </Text>
            </View>
          )
        }
      />

      {/* SELECTED TUTORS */}

      {selectedTutors.length > 0 && (
        <View style={styles.selectionBar}>
          <View style={{ flex: 1 }}>
            <Text style={styles.selectionTitle}>
              {selectedTutors.length} Tutor(s) Selected
            </Text>

            <Text style={styles.mutedText}>
              {requiredSlots} slot(s) per week per tutor
            </Text>

            {selectedTutors.some((t) => isUrgentTutor(t)) && (
              <Text style={{ fontSize: 11.5, color: "#C2410C", fontWeight: "700", marginTop: 4 }}>
                Includes an Urgent Tutor / Double Fee tutor — double fee applies for your location.
              </Text>
            )}
          </View>

          <TouchableOpacity
            style={styles.clearButton}
            onPress={clearSelectedTutors}
          >
            <Icon name="delete-outline" size={19} color="#64748B" />
          </TouchableOpacity>

          {selectedTutors.length >= 2 && (
            <TouchableOpacity
              onPress={compareSelectedBookingTutors}
              style={{marginRight: 8, minHeight: 42, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: PRIMARY_COLOR, flexDirection: "row", alignItems: "center", justifyContent: "center"}}
              accessibilityRole="button"
              accessibilityLabel="Compare selected tutors"
            >
              <Icon name="compare-arrows" size={17} color={PRIMARY_COLOR}/>
              <Text style={{color: PRIMARY_COLOR, fontWeight: "800", fontSize: 12, marginLeft: 3}}>Compare</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={styles.continueButton}
            onPress={openRequestModal}
          >
            <Text style={styles.continueText}>Continue</Text>
            <Icon name="arrow-forward" size={17} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      )}

      {/* ================================================= */}
      {/* REQUEST MODAL */}
      {/* ================================================= */}

      <Modal visible={filtersVisible} transparent animationType="fade" onRequestClose={() => setFiltersVisible(false)}>
        <View style={{flex: 1, backgroundColor: "rgba(10,20,20,0.45)", justifyContent: "center", padding: 20}}>
          <View style={{backgroundColor: "white", borderRadius: 18, padding: 18, maxHeight: "85%"}}>
            <View style={{flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10}}><Text style={{fontSize: 20, fontWeight: "800", color: "#203A36"}}>Advanced filters</Text><TouchableOpacity onPress={() => setFiltersVisible(false)}><Icon name="close" size={22} color="#64748B"/></TouchableOpacity></View>
            <ScrollView keyboardShouldPersistTaps="handled">
              {[["minRating", "Minimum rating", true], ["minFee", "Minimum fee (Rs.)", true], ["maxFee", "Maximum fee (Rs.)", true], ["minExperience", "Minimum experience (years)", false], ["maxDistance", "Maximum distance (km)", true]].map(([key, label, decimal]) => <TextInput key={key} value={draftFilters[key]} onChangeText={(value) => setDraftFilters((current) => ({...current, [key]: value.replace(decimal ? /[^0-9.]/g : /[^0-9]/g, "")}))} keyboardType={decimal ? "decimal-pad" : "number-pad"} placeholder={label} placeholderTextColor="#94A3B8" style={{borderWidth: 1, borderColor: "#DCE6E3", borderRadius: 9, paddingHorizontal: 12, paddingVertical: 10, marginTop: 9, color: "#233B37"}}/>)}
              <TextInput value={draftFilters.qualification} onChangeText={(value) => setDraftFilters((current) => ({...current, qualification: value}))} placeholder="Qualification contains…" placeholderTextColor="#94A3B8" style={{borderWidth: 1, borderColor: "#DCE6E3", borderRadius: 9, paddingHorizontal: 12, paddingVertical: 10, marginTop: 9, color: "#233B37"}}/>
              <TouchableOpacity onPress={() => setDraftFilters((current) => ({...current, labOnly: !current.labOnly}))} style={{flexDirection: "row", alignItems: "center", paddingVertical: 13}}><Icon name={draftFilters.labOnly ? "check-box" : "check-box-outline-blank"} size={21} color={PRIMARY_COLOR}/><Text style={{marginLeft: 9, color: "#344541"}}>Only tutors with completed lab</Text></TouchableOpacity>
              <View style={{flexDirection: "row", justifyContent: "space-between", marginTop: 8}}>
                <TouchableOpacity onPress={() => {setFilters({...emptyFilters}); setDraftFilters({...emptyFilters}); setFiltersVisible(false);}}><Text style={{color: "#64748B", fontWeight: "700", padding: 11}}>Clear filters</Text></TouchableOpacity>
                <TouchableOpacity onPress={() => {const values = [draftFilters.minRating,draftFilters.minFee,draftFilters.maxFee,draftFilters.minExperience,draftFilters.maxDistance].filter((value) => value !== "").map(Number); if (values.some((value) => !Number.isFinite(value) || value < 0) || (draftFilters.minFee && draftFilters.maxFee && Number(draftFilters.minFee) > Number(draftFilters.maxFee)) || (draftFilters.minRating && Number(draftFilters.minRating) > 5)) {Alert.alert("Invalid filters", "Enter valid non-negative values, a rating up to 5, and a minimum fee no greater than the maximum."); return;} setFilters({...draftFilters}); setFiltersVisible(false);}} style={{backgroundColor: PRIMARY_COLOR, paddingHorizontal: 18, paddingVertical: 11, borderRadius: 9, alignSelf: "center"}}><Text style={{color: "white", fontWeight: "800"}}>Apply filters</Text></TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal
        visible={requestModal}
        transparent
        animationType="slide"
        onRequestClose={closeRequestModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>
                  Class Request
                </Text>
                <Text style={styles.mutedText}>
                  {selectedTutors.length} tutor(s) selected
                </Text>
              </View>

              <TouchableOpacity
                onPress={closeRequestModal}
                disabled={requestLoading}
              >
                <Icon name="close" size={23} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView
              contentContainerStyle={styles.modalBody}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              
            {/* SELECTED TUTORS */}

            <Text style={styles.fieldLabel}>
              Selected Tutors & Individual Schedules
            </Text>

            {selectedTutors.map((tutor, index) => (
              <View
                key={`${tutor.tutor_id}-${index}`}
                style={styles.selectedTutorRow}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.teacherName}>
                    {index + 1}. {tutor.tutor_name}
                  </Text>

                  <Text style={styles.mutedText}>
                    {tutor.institute || "Institute unavailable"}
                  </Text>

                  <View style={{ marginTop: 6 }}>
                    {(tutor.slots || []).map((slot, slotIndex) => (
                      <Text
                        key={`${slot.day}-${slot.time}-${slotIndex}`}
                        style={styles.infoText}
                      >
                        Slot {slotIndex + 1}: {formatSlot(slot.day, slot.time)}
                      </Text>
                    ))}
                  </View>
                </View>

                <TouchableOpacity
                  disabled={requestLoading}
                  onPress={() => removeTutorCompletely(tutor.tutor_id)}
                >
                  <Icon name="close" size={20} color="#64748B" />
                </TouchableOpacity>
              </View>
            ))}

            {/* INDIVIDUAL SCHEDULE NOTICE */}

            <View style={styles.summaryCard}>
              <Text style={styles.fieldLabel}>
                Request Queue
              </Text>

              <Text style={styles.infoText}>
                Total selected tutors: {selectedTutors.length}
              </Text>

              <Text style={styles.infoText}>
                First tutor: {selectedTutors[0]?.tutor_name || "N/A"}
              </Text>

              <Text style={styles.infoText}>
                Each tutor receives their own selected day and time.
              </Text>
            </View>

            <View style={styles.notice}>
              <Icon
                name="info-outline"
                size={19}
                color={PRIMARY_COLOR}
              />

              <Text style={styles.noticeText}>
                The first selected tutor receives your request first.
                If they reject or do not accept within 2 minutes,
                the request moves to the next selected tutor.
                Each tutor keeps their own selected schedule.
              </Text>
            </View>


              {/* SLOT */}

              <View style={styles.summaryCard}>
                <Text style={styles.fieldLabel}>
                  Weekly Schedule ({requiredSlots} slot
                  {requiredSlots > 1 ? "s" : ""} per week per tutor)
                </Text>

                {selectedTutors.map((tutor, tutorIndex) => (
                  <View
                    key={`${tutor.tutor_id}-${tutorIndex}`}
                    style={{ marginTop: 6 }}
                  >
                    <Text style={styles.infoText}>
                      {tutorIndex + 1}. {tutor.tutor_name}
                    </Text>

                    {(tutor.slots || []).map((slot, slotIndex) => (
                      <Text
                        key={`${slot.day}-${slot.time}-${slotIndex}`}
                        style={styles.mutedText}
                      >
                        {"   "}Slot {slotIndex + 1}: {formatSlot(slot.day, slot.time)}
                      </Text>
                    ))}
                  </View>
                ))}
              </View>

              <View style={styles.notice}>
                <Icon name="info-outline" size={19} color={PRIMARY_COLOR} />

                <Text style={styles.noticeText}>
                  The first selected tutor receives your request first.
                  If they do not accept within 2 minutes, the request
                  moves to the next selected tutor.
                </Text>
              </View>

              {/* LEARNING MODE */}

              {/* <Text style={styles.fieldLabel}>
                Learning Mode
              </Text>

              <View style={styles.segmentedControl}>
                {["FullTime", "SpecificTime"].map((mode) => (
                  <TouchableOpacity
                    key={mode}
                    disabled={requestLoading}
                    style={[
                      styles.segmentButton,
                      learningMode === mode &&
                        styles.segmentButtonActive,
                    ]}
                    onPress={() => setLearningMode(mode)}
                  >
                    <Text
                      style={[
                        styles.segmentText,
                        learningMode === mode &&
                          styles.segmentTextActive,
                      ]}
                    >
                      {mode === "FullTime"
                        ? "Full Time"
                        : "Specific Time"}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {learningMode === "SpecificTime" && (
                <View style={styles.durationSection}>
                  <Text style={styles.fieldLabel}>
                    Learning Duration
                  </Text>

                  <TextInput
                    style={styles.textInput}
                    placeholder="Enter duration e.g. 4"
                    placeholderTextColor="#94A3B8"
                    keyboardType="numeric"
                    value={learningDuration}
                    onChangeText={setLearningDuration}
                    editable={!requestLoading}
                  />

                  <Text style={styles.fieldLabel}>
                    Duration Unit
                  </Text>

                  <View style={styles.chipContainer}>
                    {DURATION_UNITS.map((unit) => (
                      <TouchableOpacity
                        key={unit}
                        disabled={requestLoading}
                        style={[
                          styles.chip,
                          learningDurationUnit === unit &&
                            styles.chipActive,
                        ]}
                        onPress={() =>
                          setLearningDurationUnit(unit)
                        }
                      >
                        <Text
                          style={[
                            styles.chipText,
                            learningDurationUnit === unit &&
                              styles.chipTextActive,
                          ]}
                        >
                          {unit}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              )} */}

              <Text style={styles.fieldLabel}>Enrolled course plan</Text>
              <Text style={styles.helperText}>
                {planType === "Accelerated" ? "Fast track" : "Normal"}: {params.planWeeks} weeks · {params.planClassesPerWeek} class(es) per week · 16 classes total.
                The saved plan will be used for this request. Matching weekly availability is required.
              </Text>

              {/* SUBMIT */}

              <TouchableOpacity
                style={[
                  styles.submitButton,
                  requestLoading && { opacity: 0.6 },
                ]}
                disabled={requestLoading}
                onPress={sendRequest}
              >
                {requestLoading ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Icon
                      name="send"
                      size={18}
                      color="#FFFFFF"
                    />
                    <Text style={styles.submitButtonText}>
                      Send Request to {selectedTutors.length} Tutor(s)
                    </Text>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.cancelButton}
                disabled={requestLoading}
                onPress={closeRequestModal}
              >
                <Text style={styles.cancelButtonText}>
                  Cancel
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

// =====================================================
// STYLES
// =====================================================

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },

  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },

  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },

  headerSubtitle: {
    fontSize: 11,
    color: "#64748B",
    fontWeight: "600",
  },

  headerTitle: {
    fontSize: 16,
    color: "#0F172A",
    fontWeight: "700",
    marginTop: 3,
  },

  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 8,
    paddingHorizontal: 14,
    height: 46,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },

  searchInput: {
    flex: 1,
    marginLeft: 10,
    fontSize: 14,
    color: "#0F172A",
  },

  sortSection: {
    paddingHorizontal: 13,
    paddingBottom: 12,
  },

  sortLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: "#334155",
    marginBottom: 8,
  },

  sortRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },

  sortButton: {
    flex: 1,
    marginHorizontal: 3,
    height: 37,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },

  sortButtonActive: {
    backgroundColor: PRIMARY_COLOR,
    borderColor: PRIMARY_COLOR,
  },

  sortButtonText: {
    color: "#475569",
    fontSize: 11,
    fontWeight: "600",
  },

  sortButtonTextActive: {
    color: "#FFFFFF",
  },

  selectionBar: {
    marginHorizontal: 16,
    marginBottom: 10,
    padding: 10,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#D1FAE5",
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
  },

  selectionTitle: {
    color: "#0F172A",
    fontWeight: "700",
    fontSize: 13,
  },

  clearButton: {
    width: 36,
    height: 36,
    backgroundColor: "#F1F5F9",
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginHorizontal: 5,
  },

  continueButton: {
    flexDirection: "row",
    backgroundColor: PRIMARY_COLOR,
    height: 36,
    paddingHorizontal: 11,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },

  continueText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
    marginRight: 5,
  },

  centerContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
  },

  listHeaderBleed: {
    marginHorizontal: -16,
  },

  listLoading: {
    paddingVertical: 50,
  },

  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 40,
  },

  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 15,
    marginBottom: 15,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    elevation: 2,
  },

  cardSelected: {
    borderColor: PRIMARY_COLOR,
    borderWidth: 2,
  },

  recommendedCard: {
    borderColor: "#F59E0B",
    borderWidth: 2,
  },

  recommendedBadge: {
    alignSelf: "flex-start",
    backgroundColor: "#FFFBEB",
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginBottom: 9,
  },

  recommendedBadgeText: {
    color: "#B45309",
    fontSize: 11,
    fontWeight: "800",
  },

  recommendationBanner: {
    marginHorizontal: 16,
    marginBottom: 10,
    padding: 12,
    borderRadius: 11,
    backgroundColor: "#FFFBEB",
    borderWidth: 1,
    borderColor: "#FDE68A",
    flexDirection: "row",
    alignItems: "flex-start",
  },

  recommendationTitle: {
    color: "#92400E",
    fontSize: 13,
    fontWeight: "800",
  },

  recommendationText: {
    color: "#A16207",
    fontSize: 12,
    lineHeight: 17,
    marginTop: 3,
  },

  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
  },

  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#E0F2FE",
    alignItems: "center",
    justifyContent: "center",
  },

  avatarText: {
    fontSize: 18,
    fontWeight: "700",
    color: PRIMARY_COLOR,
  },

  tutorName: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0F172A",
  },

  ratingRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 3,
    gap: 4,
  },

  ratingText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0F172A",
  },

  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 9,
  },

  infoText: {
    fontSize: 12,
    color: "#475569",
    marginLeft: 7,
    flex: 1,
  },

  feeText: {
    color: PRIMARY_COLOR,
    fontSize: 13,
    fontWeight: "700",
    marginLeft: 7,
  },

  extraSection: {
    marginTop: 12,
    padding: 11,
    backgroundColor: "#F8FAFC",
    borderRadius: 11,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },

  sectionHeading: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },

  sectionTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#334155",
    marginLeft: 7,
  },

  teacherItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
    paddingVertical: 8,
  },

  teacherName: {
    fontSize: 13,
    color: "#0F172A",
    fontWeight: "700",
  },

  smallText: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 3,
  },

  mutedText: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 3,
  },

  chipContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
  },

  chip: {
    backgroundColor: "#E0F2FE",
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#BAE6FD",
  },

  chipActive: {
    backgroundColor: "#E8F5F2",
    borderColor: PRIMARY_COLOR,
  },

  chipText: {
    color: "#075985",
    fontSize: 12,
    fontWeight: "600",
  },

  chipTextActive: {
    color: PRIMARY_COLOR,
  },

  labBadge: {
    flexDirection: "row",
    alignItems: "center",
    padding: 9,
    borderRadius: 8,
  },

  slotCard: {
    marginTop: 12,
    padding: 12,
    borderWidth: 1,
    borderRadius: 11,
  },

  slotCardSelected: {
    borderWidth: 2,
    borderColor: PRIMARY_COLOR,
    backgroundColor: "#ECFDF5",
  },

  planProgressRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 10,
  },

  planProgressText: {
    marginLeft: 7,
    fontSize: 12,
    fontWeight: "700",
    color: PRIMARY_COLOR,
  },

  planBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#A7F3D0",
    borderRadius: 12,
    padding: 12,
    marginHorizontal: 16,
    marginTop: 8,
  },

  planBannerTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: "#065F46",
  },

  planBannerText: {
    fontSize: 11.5,
    color: "#047857",
    marginTop: 3,
    lineHeight: 16,
  },

  warningText: {
    color: "#B45309",
    fontSize: 11,
    marginTop: 8,
  },

  mainButton: {
    backgroundColor: PRIMARY_COLOR,
    height: 44,
    borderRadius: 10,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 13,
  },

  mainButtonText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 13,
    marginLeft: 7,
  },

  emptyContainer: {
    alignItems: "center",
    paddingVertical: 50,
  },

  emptyTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0F172A",
    marginTop: 12,
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.55)",
    justifyContent: "center",
    padding: 16,
  },

  modalCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    maxHeight: "92%",
    overflow: "hidden",
  },

  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 17,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },

  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#0F172A",
  },

  modalBody: {
    padding: 17,
    paddingBottom: 25,
  },

  selectedTutorRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: 11,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 9,
    backgroundColor: "#F8FAFC",
    marginBottom: 7,
  },

  summaryCard: {
    padding: 12,
    borderRadius: 10,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    marginVertical: 12,
  },

  fieldLabel: {
    fontSize: 13,
    color: "#334155",
    fontWeight: "700",
    marginTop: 12,
    marginBottom: 8,
  },

  notice: {
    flexDirection: "row",
    alignItems: "flex-start",
    padding: 11,
    borderRadius: 9,
    backgroundColor: "#F0FDFA",
    borderWidth: 1,
    borderColor: "#CCFBF1",
    marginVertical: 12,
  },

  noticeText: {
    flex: 1,
    marginLeft: 8,
    fontSize: 12,
    lineHeight: 18,
    color: "#115E59",
  },

  successNotice: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#DCFCE7",
    padding: 11,
    borderRadius: 9,
    marginBottom: 12,
  },

  successNoticeText: {
    flex: 1,
    marginLeft: 8,
    fontSize: 12,
    color: "#166534",
    lineHeight: 17,
  },

  helperText: {
    fontSize: 11,
    color: "#64748B",
    lineHeight: 17,
    marginBottom: 10,
  },

  segmentedControl: {
    flexDirection: "row",
    backgroundColor: "#F1F5F9",
    borderRadius: 10,
    padding: 3,
    marginVertical: 9,
  },

  segmentButton: {
    flex: 1,
    paddingVertical: 11,
    alignItems: "center",
    borderRadius: 8,
  },

  segmentButtonActive: {
    backgroundColor: "#FFFFFF",
    elevation: 2,
  },

  segmentText: {
    color: "#64748B",
    fontSize: 13,
    fontWeight: "600",
  },

  segmentTextActive: {
    color: PRIMARY_COLOR,
    fontWeight: "700",
  },

  durationSection: {
    marginTop: 5,
    marginBottom: 12,
  },

  textInput: {
    height: 45,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 9,
    paddingHorizontal: 12,
    fontSize: 14,
    color: "#0F172A",
    marginBottom: 10,
    backgroundColor: "#FFFFFF",
  },

  submitButton: {
    backgroundColor: PRIMARY_COLOR,
    minHeight: 47,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 16,
    gap: 8,
  },

  submitButtonText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 13,
  },

  cancelButton: {
    height: 43,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 5,
  },

  cancelButtonText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#64748B",
  },
});

export default StudentFindTutor;

















































// import React, { useEffect, useMemo, useState } from "react";
// import {
//   View,
//   Text,
//   StyleSheet,
//   SafeAreaView,
//   TextInput,
//   FlatList,
//   TouchableOpacity,
//   ActivityIndicator,
//   Alert,
//   Modal,
//   ScrollView,
//   StatusBar,
//   Platform,
// } from "react-native";

// import Icon from "react-native-vector-icons/MaterialIcons";
// import AsyncStorage from "@react-native-async-storage/async-storage";

// import colors from "../utils/colors";
// import {BASE_URL, apiFetch} from "../../config/api";

// const PRIMARY_COLOR = colors?.primary || "#1E8E7E";

// const DURATION_UNITS = ["Days", "Weeks", "Months"];

// const SORT_OPTIONS = [
//   { key: "institute", label: "Institute" },
//   { key: "feedback", label: "Feedback" },
//   { key: "grade", label: "Grade" },
//   { key: "fee", label: "Fee" },
// ];

// const StudentFindTutor = ({ navigation, route }) => {
//   const params = route?.params || {};

//   const {
//     courseId,
//     courseName,
//     userLat,
//     userLng,
//   } = params;

//   const recommendedTutorId = Number(params.recommendedTutorId) || null;
//   const recommendedTutorName =
//     params.recommendedTutorName || "Recommended tutor";

//   // Admin's original course settings, if supplied by previous screen.
//   const standardDurationWeeks = Number(
//     params.standardDurationWeeks ??
//     params.standard_duration_weeks ??
//     0
//   );

//   const standardClassesPerWeek = Number(
//     params.standardClassesPerWeek ??
//     params.standard_classes_per_week ??
//     0
//   );

//   const hasStandardPlan =
//     Number.isInteger(standardDurationWeeks) &&
//     standardDurationWeeks > 0 &&
//     Number.isInteger(standardClassesPerWeek) &&
//     standardClassesPerWeek > 0;

//   const originalTotalClasses = hasStandardPlan
//     ? standardDurationWeeks * standardClassesPerWeek
//     : null;

//   // =====================================================
//   // STATES
//   // =====================================================

//   const [tutorsData, setTutorsData] = useState([]);
//   const [loading, setLoading] = useState(true);
//   const [search, setSearch] = useState("");
//   const [sortBy, setSortBy] = useState("feedback");

//   const [selectedTutors, setSelectedTutors] = useState([]);
//   const [selectedRequestDay, setSelectedRequestDay] = useState("");
//   const [selectedRequestTime, setSelectedRequestTime] = useState("");

//   const [requestModal, setRequestModal] = useState(false);
//   const [requestLoading, setRequestLoading] = useState(false);

//   const [learningMode, setLearningMode] = useState("FullTime");
//   const [learningDuration, setLearningDuration] = useState("");
//   const [learningDurationUnit, setLearningDurationUnit] =
//     useState("Weeks");

//   const planType = params.planType;

//   // Number of weekly slots each tutor must be selected
//   // for (1 / 2 / 4 according to the enrolled course
//   // plan). Initialized from the previous screen and
//   // refreshed from the search API response.
//   const [requiredSlots, setRequiredSlots] = useState(
//     Number(params.planClassesPerWeek) > 0
//       ? Number(params.planClassesPerWeek)
//       : 1
//   );

//   const [planTypeState, setPlanTypeState] = useState(
//     params.planType || "Normal"
//   );

//   // =====================================================
//   // FETCH VISITING TUTORS
//   // =====================================================

//   useEffect(() => {
//     fetchTutors(sortBy);
//     // eslint-disable-next-line react-hooks/exhaustive-deps
//   }, [sortBy, courseId, userLat, userLng]);

//   const fetchTutors = async (selectedSort = "feedback") => {
//     try {
//       setLoading(true);

//       if (!courseId || userLat == null || userLng == null) {
//         setTutorsData([]);
//         Alert.alert(
//           "Missing Information",
//           "Course or student location is missing."
//         );
//         return;
//       }

//       const latitude = Number(userLat);
//       const longitude = Number(userLng);

//       if (
//         !Number.isFinite(latitude) ||
//         !Number.isFinite(longitude) ||
//         latitude < -90 ||
//         latitude > 90 ||
//         longitude < -180 ||
//         longitude > 180
//       ) {
//         setTutorsData([]);
//         Alert.alert(
//           "Invalid Location",
//           "Please provide a valid student location."
//         );
//         return;
//       }

//       const token = await AsyncStorage.getItem("token");

//       if (!token) {
//         setTutorsData([]);
//         Alert.alert(
//           "Authentication Error",
//           "Your session has expired. Please login again."
//         );
//         return;
//       }

//       const url =
//         `${BASE_URL}/Student/search-by-time-location-visiting-tutor` +
//         `?userLat=${encodeURIComponent(latitude)}` +
//         `&userLng=${encodeURIComponent(longitude)}` +
//         `&courseId=${encodeURIComponent(courseId)}` +
//         `&sortBy=${encodeURIComponent(selectedSort)}`;

//       console.log("SEARCH VISITING TUTORS:", url);

//       const response = await apiFetch(url, {
//         method: "GET",
//         headers: {
//           Accept: "application/json",
//           Authorization: `Bearer ${token}`,
//         },
//       });

//       const responseText = await response.text();

//       let data = {};

//       try {
//         data = responseText ? JSON.parse(responseText) : {};
//       } catch {
//         data = { message: responseText };
//       }

//       console.log("SEARCH STATUS:", response.status);
//       console.log("SEARCH RESPONSE:", data);

//       if (!response.ok) {
//         setTutorsData([]);
//         Alert.alert(
//           "Search Failed",
//           data?.message || "Unable to find available tutors."
//         );
//         return;
//       }

//       const fetchedTutors = Array.isArray(data?.tutors)
//         ? data.tutors
//         : [];

//       // Keep the existing result set, but put the tutor chosen in Top 5
//       // Tutors first so it is visible without changing normal search behavior.
//       setTutorsData(
//         recommendedTutorId
//           ? [...fetchedTutors].sort((a, b) => {
//               const aRecommended =
//                 Number(a?.tutor_id) === recommendedTutorId;
//               const bRecommended =
//                 Number(b?.tutor_id) === recommendedTutorId;
//               if (aRecommended === bRecommended) return 0;
//               return aRecommended ? -1 : 1;
//             })
//           : fetchedTutors
//       );

//       // Plan requirement returned by the backend
//       // (authoritative source of truth).

//       if (Number(data?.required_slots_per_week) > 0) {
//         setRequiredSlots(
//           Number(data.required_slots_per_week)
//         );
//       }

//       if (data?.plan_type) {
//         setPlanTypeState(data.plan_type);
//       }
//     } catch (error) {
//       console.log("FETCH TUTORS ERROR:", error);
//       setTutorsData([]);

//       Alert.alert(
//         "Connection Error",
//         "Unable to connect to the server. Please try again."
//       );
//     } finally {
//       setLoading(false);
//     }
//   };

//   // =====================================================
//   // HELPERS
//   // =====================================================

//   const getInstitute = (item) =>
//     item?.institute || "Institute unavailable";

//   const getGrade = (item) => item?.grade || "N/A";

//   const getHourlyRate = (item) => {
//     const value = Number(item?.hourly_rate ?? 0);
//     return Number.isFinite(value) ? value : 0;
//   };

//   const getRating = (item) => {
//     const value = Number(item?.average_rating ?? 0);
//     return Number.isFinite(value) ? value : 0;
//   };

//   const getReviewCount = (item) => {
//     const value = Number(item?.total_reviews ?? 0);
//     return Number.isFinite(value) ? value : 0;
//   };

//   const getDistance = (item) => {
//     const value = Number(item?.distance ?? 0);
//     return Number.isFinite(value) ? value : 0;
//   };

//   const getPreviousTeachers = (item) =>
//     Array.isArray(item?.previous_teachers)
//       ? item.previous_teachers
//       : [];

//   const getProgrammingLanguages = (item) =>
//     Array.isArray(item?.programming_languages)
//       ? item.programming_languages
//       : [];

//   const isTutorSelected = (tutorId) =>
//     selectedTutors.some(
//       (tutor) => Number(tutor.tutor_id) === Number(tutorId)
//     );

//   const getTutorSelectedSlots = (tutorId) => {
//     const tutor = selectedTutors.find(
//       (tutor) => Number(tutor.tutor_id) === Number(tutorId)
//     );

//     return tutor?.slots || [];
//   };

//   const isSlotSelected = (tutorId, day, time) =>
//     getTutorSelectedSlots(tutorId).some(
//       (slot) =>
//         String(slot.day || "").trim() ===
//           String(day || "").trim() &&
//         String(slot.time || "").trim() ===
//           String(time || "").trim()
//     );

//   const clearSelectedTutors = () => {
//     setSelectedTutors([]);
//     setSelectedRequestDay("");
//     setSelectedRequestTime("");
//     setRequestModal(false);
//   };

//   // Removes a tutor and ALL their selected slots
//   // (used by the request modal's remove button).
//   const removeTutorCompletely = (tutorId) => {
//     const remaining = selectedTutors.filter(
//       (tutor) => Number(tutor.tutor_id) !== Number(tutorId)
//     );

//     setSelectedTutors(remaining);

//     setSelectedRequestDay(remaining[0]?.slots?.[0]?.day || "");
//     setSelectedRequestTime(remaining[0]?.slots?.[0]?.time || "");
//   };


//   const resetRequestFields = () => {
//     setLearningMode("FullTime");
//     setLearningDuration("");
//     setLearningDurationUnit("Weeks");
//   };

//   // =====================================================
//   // SELECT / UNSELECT TUTOR
//   // =====================================================

  
// const toggleTutorSelection = (item) => {
//   const tutorId = Number(item?.tutor_id);

//   if (!Number.isInteger(tutorId) || tutorId <= 0) {
//     Alert.alert("Error", "Invalid tutor selected.");
//     return;
//   }

//   const itemDay = String(item?.day || "").trim();
//   const itemTime = String(item?.time || "").trim();

//   if (!itemDay || !itemTime) {
//     Alert.alert(
//       "Invalid Schedule",
//       "Tutor day or time is missing."
//     );
//     return;
//   }

//   if (item?.is_available === false) {
//     Alert.alert(
//       "Tutor Unavailable",
//       item?.availability_message ||
//         "This tutor is unavailable for this slot."
//     );
//     return;
//   }

//   const alreadySelected = isTutorSelected(tutorId);

//   // =========================================
//   // CASE 1: SLOT ALREADY SELECTED -> REMOVE IT
//   // =========================================

//   if (alreadySelected && isSlotSelected(tutorId, itemDay, itemTime)) {
//     const remaining = selectedTutors
//       .map((tutor) =>
//         Number(tutor.tutor_id) === tutorId
//           ? {
//               ...tutor,
//               slots: tutor.slots.filter(
//                 (slot) =>
//                   String(slot.day || "").trim() !== itemDay ||
//                   String(slot.time || "").trim() !== itemTime
//               ),
//             }
//           : tutor
//       )
//       .filter((tutor) => (tutor.slots || []).length > 0);

//     setSelectedTutors(remaining);

//     // Keep first tutor schedule for compatibility
//     setSelectedRequestDay(remaining[0]?.slots?.[0]?.day || "");
//     setSelectedRequestTime(remaining[0]?.slots?.[0]?.time || "");

//     if (remaining.length === 0) {
//       setRequestModal(false);
//     }

//     return;
//   }

//   // ==================================================
//   // CASE 2: TUTOR SELECTED, NEW SLOT -> RESPECT PLAN LIMIT
//   // ==================================================

//   if (alreadySelected) {
//     const currentSlots = getTutorSelectedSlots(tutorId);

//     if (currentSlots.length >= requiredSlots) {
//       Alert.alert(
//         "Plan Limit Reached",
//         `Your plan allows exactly ${requiredSlots} slot(s) per week for this tutor. Remove a selected slot first to choose a different one.`
//       );
//       return;
//     }

//     setSelectedTutors((previous) =>
//       previous.map((tutor) =>
//         Number(tutor.tutor_id) === tutorId
//           ? {
//               ...tutor,
//               slots: [
//                 ...tutor.slots,
//                 { day: itemDay, time: itemTime },
//               ],
//             }
//           : tutor
//       )
//     );

//     return;
//   }

//   // ==================================================
//   // CASE 3: TUTOR NOT SELECTED YET -> SELECT WITH THIS SLOT
//   // ==================================================

//   const selectedTutor = {
//     tutor_id: tutorId,
//     tutor_name: item?.tutor_name || "Tutor",
//     location: item?.location || "",
//     distance: item?.distance ?? 0,
//     tutor_radius: item?.tutor_radius ?? 0,
//     institute: item?.institute || "",
//     grade: item?.grade || "",
//     hourly_rate: item?.hourly_rate ?? 0,
//     average_rating: item?.average_rating ?? 0,
//     total_reviews: item?.total_reviews ?? 0,
//     lab_completed: item?.lab_completed === true,
//     previous_teachers: getPreviousTeachers(item),
//     programming_languages: getProgrammingLanguages(item),

//     // ALL weekly slots selected for this tutor.
//     // More slots are added by tapping other slot cards.
//     slots: [{ day: itemDay, time: itemTime }],

//     is_available: item?.is_available !== false,
//   };

//   setSelectedTutors((previous) => {
//     const updated = [...previous, selectedTutor];

//     // Keep first tutor schedule for compatibility
//     setSelectedRequestDay(updated[0]?.slots?.[0]?.day || "");
//     setSelectedRequestTime(updated[0]?.slots?.[0]?.time || "");

//     return updated;
//   });
// };


//   // =====================================================
//   // REQUEST MODAL
//   // =====================================================

  
// const openRequestModal = () => {
//   if (selectedTutors.length === 0) {
//     Alert.alert(
//       "Select Tutor",
//       "Please select at least one tutor."
//     );
//     return;
//   }

//   const invalidTutor = selectedTutors.find(
//     (tutor) =>
//       !tutor.tutor_id ||
//       !Array.isArray(tutor.slots) ||
//       tutor.slots.length !== requiredSlots ||
//       tutor.slots.some(
//         (slot) =>
//           !String(slot?.day || "").trim() ||
//           !String(slot?.time || "").trim()
//       )
//   );

//   if (invalidTutor) {
//     Alert.alert(
//       "Missing Slots",
//       `Your plan requires exactly ${requiredSlots} slot(s) per week for ${invalidTutor.tutor_name || "each tutor"}. Currently selected: ${(invalidTutor.slots || []).length}.`
//     );
//     return;
//   }

//   resetRequestFields();
//   setRequestModal(true);
// };


//   const closeRequestModal = () => {
//     if (requestLoading) return;

//     setRequestModal(false);
//     resetRequestFields();
//   };

//   // =====================================================
//   // DATE VALIDATION
//   // =====================================================

//   const validateStartDate = (dateString) => {
//     const value = String(dateString || "").trim();

//     const match = value.match(
//       /^(\d{4})-(\d{2})-(\d{2})$/
//     );

//     if (!match) {
//       return {
//         valid: false,
//         message: "Enter date in YYYY-MM-DD format.",
//       };
//     }

//     const year = Number(match[1]);
//     const month = Number(match[2]);
//     const day = Number(match[3]);

//     const parsed = new Date(year, month - 1, day);

//     const validCalendarDate =
//       parsed.getFullYear() === year &&
//       parsed.getMonth() === month - 1 &&
//       parsed.getDate() === day;

//     if (!validCalendarDate) {
//       return {
//         valid: false,
//         message: "Please enter a valid calendar date.",
//       };
//     }

//     const today = new Date();
//     today.setHours(0, 0, 0, 0);

//     if (parsed < today) {
//       return {
//         valid: false,
//         message: "Start date cannot be in the past.",
//       };
//     }

//     return { valid: true, value };
//   };

//   // =====================================================
//   // CREATE REQUEST - MATCHES BACKEND DTO
//   // =====================================================

  
// const sendRequest = async () => {
//   if (requestLoading) return;

//   try {
//     // STEP 1: Basic validation

//     if (!courseId) {
//       Alert.alert("Validation Error", "Course is not selected.");
//       return;
//     }

//     if (selectedTutors.length === 0) {
//       Alert.alert("Validation Error", "Select at least one tutor.");
//       return;
//     }

//     // STEP 2: Validate individual tutor schedules
//     // (each tutor must carry exactly the number of
//     // weekly slots required by the enrolled plan)

//     const invalidTutor = selectedTutors.find(
//       (tutor) =>
//         !Number.isInteger(Number(tutor.tutor_id)) ||
//         Number(tutor.tutor_id) <= 0 ||
//         !Array.isArray(tutor.slots) ||
//         tutor.slots.length !== requiredSlots ||
//         tutor.slots.some(
//           (slot) =>
//             !String(slot?.day || "").trim() ||
//             !String(slot?.time || "").trim()
//         )
//     );

//     if (invalidTutor) {
//       Alert.alert(
//         "Invalid Schedule",
//         `Exactly ${requiredSlots} slot(s) per week are required for ${invalidTutor.tutor_name || "a selected tutor"}.`
//       );
//       return;
//     }

//     // STEP 3: Learning mode

//     if (
//       learningMode !== "FullTime" &&
//       learningMode !== "SpecificTime"
//     ) {
//       Alert.alert("Validation Error", "Invalid learning mode.");
//       return;
//     }

//     // STEP 4: Learning duration

//     let durationValue = null;
//     let durationUnitValue = null;

//     if (learningMode === "SpecificTime") {
//       const parsedDuration = Number(
//         String(learningDuration).trim()
//       );

//       if (
//         !String(learningDuration).trim() ||
//         !Number.isFinite(parsedDuration) ||
//         parsedDuration <= 0
//       ) {
//         Alert.alert(
//           "Invalid Duration",
//           "Enter a duration greater than zero."
//         );
//         return;
//       }

//       durationValue = parsedDuration;
//       durationUnitValue = learningDurationUnit;
//     }

//     // STEP 5: Individual tutor requests
//     // Preserve selected order because backend creates tutor sequence
//     // according to the order of tutor_requests.

//     const tutorRequests = [];
//     const uniqueTutorIds = new Set();

//     for (const tutor of selectedTutors) {
//       const tutorId = Number(tutor.tutor_id);

//       if (!Number.isInteger(tutorId) || tutorId <= 0) {
//         Alert.alert(
//           "Validation Error",
//           "Invalid tutor selected."
//         );
//         return;
//       }

//       if (uniqueTutorIds.has(tutorId)) {
//         Alert.alert(
//           "Duplicate Tutor",
//           "A tutor cannot be selected more than once."
//         );
//         return;
//       }

//       uniqueTutorIds.add(tutorId);

//       tutorRequests.push({
//         tutor_id: tutorId,

//         // Primary slot = first selected slot
//         day: String(tutor.slots[0].day).trim(),
//         time: String(tutor.slots[0].time).trim(),

//         // ALL weekly slots selected for this tutor
//         slots: tutor.slots.map((slot) => ({
//           day: String(slot.day).trim(),
//           time: String(slot.time).trim(),
//         })),
//       });
//     }

//     if (tutorRequests.length === 0) {
//       Alert.alert(
//         "Validation Error",
//         "No valid tutor selected."
//       );
//       return;
//     }

//     // The backend obtains the saved plan from the enrollment.

//     // STEP 9: EXACT REQUEST BODY
//     // Matches the new CreateRequestDto.

//     const requestBody = {
//       course_id: Number(courseId),

//       // Every tutor has an individual day and time
//       tutor_requests: tutorRequests,

//       learning_mode: learningMode,
//       learning_duration: durationValue,
//       learning_duration_unit: durationUnitValue,

//     };

//     console.log(
//       "CREATE REQUEST BODY:",
//       JSON.stringify(requestBody, null, 2)
//     );

//     // STEP 10: Authentication

//     const token = await AsyncStorage.getItem("token");

//     if (!token) {
//       Alert.alert(
//         "Authentication Error",
//         "Your login session has expired. Please login again."
//       );
//       return;
//     }

//     // STEP 11: API CALL

//     setRequestLoading(true);

//     const response = await apiFetch(
//       `${BASE_URL}/Student/create-request`,
//       {
//         method: "POST",
//         headers: {
//           Accept: "application/json",
//           "Content-Type": "application/json",
//           Authorization: `Bearer ${token}`,
//         },
//         body: JSON.stringify(requestBody),
//       }
//     );

//     const responseText = await response.text();

//     let data = {};

//     try {
//       data = responseText
//         ? JSON.parse(responseText)
//         : {};
//     } catch {
//       data = {
//         message: responseText || "Unknown server response.",
//       };
//     }

//     console.log("CREATE REQUEST STATUS:", response.status);

//     console.log(
//       "CREATE REQUEST RESPONSE:",
//       JSON.stringify(data, null, 2)
//     );

//     // STEP 12: SUCCESS RESPONSE

//     if (response.ok && data?.success === true) {
//       let successMessage =
//         data?.message || "Tutor request created successfully.";

//       successMessage +=
//         `\n\nRequest Group ID: ${data?.request_group_id ?? "N/A"}`;

//       successMessage +=
//         `\nRequest ID: ${data?.request_id ?? "N/A"}`;

//       successMessage +=
//         `\nCourse Plan ID: ${data?.plan_id ?? "N/A"}`;

//       successMessage +=
//         `\n\nTotal Tutors: ${data?.total_tutors ?? tutorRequests.length}`;

//       successMessage +=
//         `\nCurrent Tutor: #${data?.current_tutor_id ?? "N/A"}`;

//       successMessage +=
//         `\nTutor Sequence: ${data?.current_tutor_sequence ?? 1}`;

//       successMessage +=
//         `\nPlan Type: ${data?.plan_type ?? planType}`;

//       successMessage +=
//         `\n\nOriginal Duration: ${data?.original_duration_weeks ?? "N/A"} weeks`;

//       successMessage +=
//         `\nOriginal Classes/Week: ${data?.original_classes_per_week ?? "N/A"}`;

//       successMessage +=
//         `\nRequested Duration: ${data?.requested_duration_weeks ?? "N/A"} weeks`;

//       successMessage +=
//         `\nRequested Classes/Week: ${data?.requested_classes_per_week ?? "N/A"}`;

//       successMessage +=
//         `\nTotal Classes: ${data?.total_classes ?? "N/A"}`;

//       successMessage +=
//         `\nStart Date: ${data?.start_date ?? "N/A"}`;

//       // Show each tutor's individual schedule

//       const returnedTutorRequests = Array.isArray(data?.tutor_requests)
//         ? data.tutor_requests
//         : [];

//       if (returnedTutorRequests.length > 0) {
//         successMessage += "\n\nSelected Tutor Schedules:";

//         returnedTutorRequests.forEach((tutor, index) => {
//           successMessage +=
//             `\n\n${index + 1}. Tutor #${tutor.tutor_id}` +
//             `\nDay: ${tutor.day}` +
//             `\nTime: ${tutor.time}` +
//             `\nStatus: ${tutor.status}`;

//           if (Array.isArray(tutor.slots)) {
//             tutor.slots.forEach((slot, slotIndex) => {
//               successMessage +=
//                 `\nSlot ${slotIndex + 1}: ${slot.day} · ${slot.time}`;
//             });
//           }
//         });
//       }

//       if (data?.response_deadline) {
//         successMessage +=
//           "\n\nThe first selected tutor has 2 minutes to accept your request.";
//       }

//       // Clear screen selection only after successful request.

//       setRequestModal(false);
//       clearSelectedTutors();
//       resetRequestFields();

//       Alert.alert(
//         "Request Sent Successfully",
//         successMessage,
//         [
//           {
//             text: "OK",
//             onPress: () => {
//               // Keep user on this screen.
//               // Refresh tutor availability.
//               fetchTutors(sortBy);
//             },
//           },
//         ]
//       );

//       return;
//     }

//     // STEP 13: BACKEND VALIDATION ERRORS

//     const serverMessage =
//       data?.message ||
//       data?.error ||
//       data?.title ||
//       data?.detail ||
//       `Server returned HTTP ${response.status}.`;

//     let extraMessage = "";

//     if (data?.request_group_id) {
//       extraMessage +=
//         `\n\nExisting Request Group ID: ${data.request_group_id}`;
//     }

//     if (
//       Array.isArray(data?.missing_tutor_ids) &&
//       data.missing_tutor_ids.length > 0
//     ) {
//       extraMessage +=
//         `\n\nMissing Tutor IDs: ${data.missing_tutor_ids.join(", ")}`;
//     }

//     if (
//       Array.isArray(data?.duplicate_tutor_ids) &&
//       data.duplicate_tutor_ids.length > 0
//     ) {
//       extraMessage +=
//         `\n\nDuplicate Tutor IDs: ${data.duplicate_tutor_ids.join(", ")}`;
//     }

//     if (data?.original_total_classes != null) {
//       extraMessage +=
//         `\n\nOriginal Total Classes: ${data.original_total_classes}`;
//     }

//     if (data?.requested_total_classes != null) {
//       extraMessage +=
//         `\nRequested Total Classes: ${data.requested_total_classes}`;
//     }

//     if (data?.error) {
//       extraMessage += `\n\nDetails: ${data.error}`;
//     }

//     Alert.alert(
//       `Request Failed (${response.status})`,
//       serverMessage + extraMessage
//     );
//   } catch (error) {
//     console.log("CREATE REQUEST ERROR:", error);

//     Alert.alert(
//       "Request Failed",
//       error?.message || "Unable to connect to the server."
//     );
//   } finally {
//     setRequestLoading(false);
//   }
// };


//   // =====================================================
//   // FLATTEN TUTOR RESPONSE
//   // =====================================================

//   const flattenedTutors = useMemo(() => {
//     return tutorsData.flatMap((tutor) => {
//       const slots = Array.isArray(tutor?.common_slots)
//         ? tutor.common_slots
//         : [];

//       const information = {
//         tutor_id: tutor?.tutor_id,
//         tutor_name: tutor?.tutor_name,
//         location: tutor?.location,
//         distance: tutor?.distance,
//         tutor_radius: tutor?.tutor_radius,
//         institute: tutor?.institute,
//         grade: tutor?.grade,
//         hourly_rate: tutor?.hourly_rate,
//         average_rating: tutor?.average_rating,
//         total_reviews: tutor?.total_reviews,
//         lab_completed: tutor?.lab_completed === true,
//         previous_teachers: getPreviousTeachers(tutor),
//         programming_languages: getProgrammingLanguages(tutor),
//       };

//       if (slots.length === 0) {
//         return [{
//           ...information,
//           id: `tutor-${tutor?.tutor_id}`,
//           day: "",
//           time: "",
//           is_available: false,
//           availability_message: "No common schedule available.",
//         }];
//       }

//       return slots.map((slot, index) => ({
//         ...information,
//         id: `${tutor?.tutor_id}-${slot?.day}-${slot?.time}-${index}`,
//         day: slot?.day || "",
//         time: slot?.time || "",
//         is_available: slot?.is_available !== false,
//         availability_message: slot?.availability_message || "",
//         request_type: slot?.request_type || "",
//         class_date: slot?.class_date || null,
//       }));
//     });
//   }, [tutorsData]);

//   // =====================================================
//   // SEARCH FILTER
//   // =====================================================

//   const filteredTutors = useMemo(() => {
//     const searchText = String(search || "")
//       .trim()
//       .toLowerCase();

//     if (!searchText) return flattenedTutors;

//     return flattenedTutors.filter((item) => {
//       const basicMatch = [
//         item?.tutor_name,
//         item?.institute,
//         item?.grade,
//       ].some((value) =>
//         String(value || "").toLowerCase().includes(searchText)
//       );

//       const teacherMatch = getPreviousTeachers(item).some(
//         (teacher) =>
//           [
//             teacher?.teacher_name,
//             teacher?.institute,
//             teacher?.course_id,
//             teacher?.study_year,
//             teacher?.description,
//           ].some((value) =>
//             String(value || "").toLowerCase().includes(searchText)
//           )
//       );

//       const languageMatch = getProgrammingLanguages(item).some(
//         (language) =>
//           String(language?.language_name || "")
//             .toLowerCase()
//             .includes(searchText)
//       );

//       return basicMatch || teacherMatch || languageMatch;
//     });
//   }, [flattenedTutors, search]);

//   // =====================================================
//   // RENDER PREVIOUS TEACHERS
//   // =====================================================

//   const renderPreviousTeachers = (item) => {
//     const teachers = getPreviousTeachers(item);

//     return (
//       <View style={styles.extraSection}>
//         <View style={styles.sectionHeading}>
//           <Icon name="person-search" size={18} color={PRIMARY_COLOR} />
//           <Text style={styles.sectionTitle}>
//             Previously Studied Under
//           </Text>
//         </View>

//         {teachers.length > 0 ? (
//           teachers.map((teacher, index) => (
//             <View
//               key={`${teacher?.previous_teacher_id || index}-${index}`}
//               style={styles.teacherItem}
//             >
//               <Icon name="school" size={17} color={PRIMARY_COLOR} />

//               <View style={{ flex: 1, marginLeft: 9 }}>
//                 <Text style={styles.teacherName}>
//                   {teacher?.teacher_name || "Teacher unavailable"}
//                 </Text>

//                 {!!teacher?.institute && (
//                   <Text style={styles.smallText}>
//                     Institute: {teacher.institute}
//                   </Text>
//                 )}

//                 {!!teacher?.course_id && (
//                   <Text style={styles.smallText}>
//                     Course ID: {teacher.course_id}
//                   </Text>
//                 )}

//                 {!!teacher?.study_year && (
//                   <Text style={styles.smallText}>
//                     Study Year: {teacher.study_year}
//                   </Text>
//                 )}

//                 {!!teacher?.description && (
//                   <Text style={styles.smallText}>
//                     {teacher.description}
//                   </Text>
//                 )}
//               </View>
//             </View>
//           ))
//         ) : (
//           <Text style={styles.mutedText}>
//             No previous teacher information provided.
//           </Text>
//         )}
//       </View>
//     );
//   };

//   // =====================================================
//   // RENDER PROGRAMMING LANGUAGES
//   // =====================================================

//   const renderProgrammingLanguages = (item) => {
//     const languages = getProgrammingLanguages(item);

//     return (
//       <View style={styles.extraSection}>
//         <View style={styles.sectionHeading}>
//           <Icon name="code" size={18} color={PRIMARY_COLOR} />
//           <Text style={styles.sectionTitle}>
//             Programming Languages
//           </Text>
//         </View>

//         {languages.length > 0 ? (
//           <View style={styles.chipContainer}>
//             {languages.map((language, index) => (
//               <View
//                 key={`${language?.language_id || index}-${index}`}
//                 style={styles.chip}
//               >
//                 <Text style={styles.chipText}>
//                   {language?.language_name || "Unknown"}
//                 </Text>
//               </View>
//             ))}
//           </View>
//         ) : (
//           <Text style={styles.mutedText}>
//             No programming languages provided.
//           </Text>
//         )}
//       </View>
//     );
//   };

//   // =====================================================
//   // RENDER LAB STATUS
//   // =====================================================

//   const renderLabStatus = (item) => {
//     const completed = item?.lab_completed === true;

//     return (
//       <View style={styles.extraSection}>
//         <View style={styles.sectionHeading}>
//           <Icon name="science" size={18} color={PRIMARY_COLOR} />
//           <Text style={styles.sectionTitle}>Course Lab Status</Text>
//         </View>

//         <View
//           style={[
//             styles.labBadge,
//             {
//               backgroundColor: completed ? "#DCFCE7" : "#FEF3C7",
//             },
//           ]}
//         >
//           <Icon
//             name={completed ? "check-circle" : "info-outline"}
//             size={17}
//             color={completed ? "#15803D" : "#B45309"}
//           />

//           <Text
//             style={{
//               marginLeft: 7,
//               fontSize: 12,
//               fontWeight: "700",
//               color: completed ? "#15803D" : "#B45309",
//             }}
//           >
//             {completed
//               ? "Lab Attended / Completed"
//               : "Lab Not Completed"}
//           </Text>
//         </View>
//       </View>
//     );
//   };

//   // =====================================================
//   // RENDER SORT BUTTON
//   // =====================================================

//   const renderSortButton = (option) => {
//     const active = sortBy === option.key;

//     return (
//       <TouchableOpacity
//         key={option.key}
//         style={[
//           styles.sortButton,
//           active && styles.sortButtonActive,
//         ]}
//         onPress={() => setSortBy(option.key)}
//       >
//         <Text
//           style={[
//             styles.sortButtonText,
//             active && styles.sortButtonTextActive,
//           ]}
//         >
//           {option.label}
//         </Text>
//       </TouchableOpacity>
//     );
//   };

//   // =====================================================
//   // RENDER TUTOR CARD
//   // =====================================================

//   const renderTutor = ({ item }) => {
//     const unavailable = item?.is_available === false;
//     const recommended =
//       Number(item?.tutor_id) === Number(recommendedTutorId);
//     const selected = isTutorSelected(item?.tutor_id);

//     const tutorSelectedSlots = getTutorSelectedSlots(
//       item?.tutor_id
//     );

//     const slotSelected = isSlotSelected(
//       item?.tutor_id,
//       item?.day,
//       item?.time
//     );

//     return (
//       <View
//         style={[
//           styles.card,
//           selected && styles.cardSelected,
//           recommended && styles.recommendedCard,
//         ]}
//       >
//         {recommended && (
//           <View style={styles.recommendedBadge}>
//             <Text style={styles.recommendedBadgeText}>Top pick</Text>
//           </View>
//         )}

//         <View style={styles.cardHeader}>
//           <View style={styles.avatar}>
//             <Text style={styles.avatarText}>
//               {item?.tutor_name
//                 ? item.tutor_name.charAt(0).toUpperCase()
//                 : "T"}
//             </Text>
//           </View>

//           <View style={{ flex: 1, marginLeft: 12 }}>
//             <Text style={styles.tutorName}>
//               {item?.tutor_name || "Tutor"}
//             </Text>

//             <View style={styles.ratingRow}>
//               <Icon name="star" size={16} color="#F59E0B" />
//               <Text style={styles.ratingText}>
//                 {getRating(item).toFixed(1)}
//               </Text>
//               <Text style={styles.mutedText}>
//                 ({getReviewCount(item)} reviews)
//               </Text>
//             </View>
//           </View>

//           <Icon
//             name={slotSelected ? "check-circle" : "radio-button-unchecked"}
//             size={25}
//             color={slotSelected ? PRIMARY_COLOR : "#CBD5E1"}
//           />
//         </View>

//         <View style={styles.infoRow}>
//           <Icon name="school" size={16} color="#64748B" />
//           <Text style={styles.infoText}>
//             {getInstitute(item)}
//           </Text>
//         </View>

//         <View style={styles.infoRow}>
//           <Icon name="grade" size={16} color="#64748B" />
//           <Text style={styles.infoText}>
//             Grade: {getGrade(item)}
//           </Text>
//         </View>

//         <View style={styles.infoRow}>
//           <Icon name="payments" size={16} color={PRIMARY_COLOR} />
//           <Text style={styles.feeText}>
//             Rs. {getHourlyRate(item)} / hour
//           </Text>
//         </View>

//         <View style={styles.infoRow}>
//           <Icon name="place" size={16} color="#64748B" />
//           <Text style={styles.infoText}>
//             {item?.location || "Location unavailable"}
//           </Text>
//         </View>

//         <View style={styles.infoRow}>
//           <Icon name="near-me" size={16} color="#64748B" />
//           <Text style={styles.infoText}>
//             {getDistance(item).toFixed(2)} km away
//           </Text>
//         </View>

//         {renderLabStatus(item)}
//         {renderPreviousTeachers(item)}
//         {renderProgrammingLanguages(item)}

//         {selected && (
//           <View style={styles.planProgressRow}>
//             <Icon
//               name="event-available"
//               size={16}
//               color={PRIMARY_COLOR}
//             />

//             <Text style={styles.planProgressText}>
//               Selected slots: {tutorSelectedSlots.length} /{" "}
//               {requiredSlots} per week
//             </Text>
//           </View>
//         )}

//         <View
//           style={[
//             styles.slotCard,
//             {
//               backgroundColor: unavailable ? "#FFFBEB" : "#F0FDF4",
//               borderColor: unavailable ? "#FDE68A" : "#BBF7D0",
//             },
//             slotSelected && styles.slotCardSelected,
//           ]}
//         >
//           <View style={styles.infoRow}>
//             <Icon
//               name={unavailable ? "cancel" : "check-circle"}
//               size={18}
//               color={unavailable ? "#B45309" : "#15803D"}
//             />

//             <Text
//               style={{
//                 fontSize: 13,
//                 fontWeight: "700",
//                 color: unavailable ? "#B45309" : "#15803D",
//               }}
//             >
//               {unavailable ? "Slot Unavailable" : "Available Slot"}
//             </Text>
//           </View>

//           <View style={styles.infoRow}>
//             <Icon name="event" size={16} color="#475569" />
//             <Text style={styles.infoText}>
//               {item?.day || "Day unavailable"}
//             </Text>
//           </View>

//           <View style={styles.infoRow}>
//             <Icon name="schedule" size={16} color="#475569" />
//             <Text style={styles.infoText}>
//               {item?.time || "Time unavailable"}
//             </Text>
//           </View>

//           {unavailable && (
//             <Text style={styles.warningText}>
//               {item?.availability_message ||
//                 "Tutor unavailable for this slot."}
//             </Text>
//           )}
//         </View>

//         <TouchableOpacity
//           style={[
//             styles.mainButton,
//             slotSelected && { backgroundColor: "#15803D" },
//             unavailable && { opacity: 0.5 },
//           ]}
//           disabled={unavailable}
//           onPress={() => toggleTutorSelection(item)}
//         >
//           <Icon
//             name={slotSelected ? "check-circle" : "add-circle-outline"}
//             size={19}
//             color="#FFFFFF"
//           />

//           <Text style={styles.mainButtonText}>
//             {slotSelected
//               ? "Slot Selected (tap to remove)"
//               : selected
//               ? `Add Slot (${tutorSelectedSlots.length}/${requiredSlots})`
//               : "Select Slot"}
//           </Text>
//         </TouchableOpacity>
//       </View>
//     );
//   };

//   // =====================================================
//   // MAIN UI
//   // =====================================================

//   return (
//     <SafeAreaView style={styles.container}>
//       <StatusBar
//         barStyle="dark-content"
//         backgroundColor="#F8FAFC"
//       />

//       {/* HEADER */}

//       <View style={styles.topBar}>
//         <TouchableOpacity
//           style={styles.backButton}
//           onPress={() => navigation.goBack()}
//         >
//           <Icon name="arrow-back" size={22} color="#0F172A" />
//         </TouchableOpacity>

//         <View style={{ flex: 1, alignItems: "center" }}>
//           <Text style={styles.headerSubtitle}>
//             TUTOR DISCOVERY
//           </Text>

//           <Text style={styles.headerTitle} numberOfLines={1}>
//             {courseName || "Available Tutors"}
//           </Text>
//         </View>

//         <View style={{ width: 40 }} />
//       </View>

//       {/* SEARCH */}

//       <View style={styles.searchContainer}>
//         <Icon name="search" size={20} color="#94A3B8" />

//         <TextInput
//           placeholder="Search tutor, teacher, institute..."
//           placeholderTextColor="#94A3B8"
//           value={search}
//           onChangeText={setSearch}
//           style={styles.searchInput}
//         />

//         {search.length > 0 && (
//           <TouchableOpacity onPress={() => setSearch("")}>
//             <Icon name="close" size={19} color="#94A3B8" />
//           </TouchableOpacity>
//         )}
//       </View>

//       {/* SORT */}

//       <View style={styles.sortSection}>
//         <Text style={styles.sortLabel}>Sort by:</Text>

//         <View style={styles.sortRow}>
//           {SORT_OPTIONS.map(renderSortButton)}
//         </View>
//       </View>

//       {recommendedTutorId ? (
//         <View style={styles.recommendationBanner}>
//           <Icon name="star" size={19} color="#F59E0B" />
//           <View style={{ flex: 1, marginLeft: 8 }}>
//             <Text style={styles.recommendationTitle}>
//               Recommended: {recommendedTutorName}
//             </Text>
//             <Text style={styles.recommendationText}>
//               This tutor is shown first. Tap an available slot to select them,
//               then continue with the existing enrollment request.
//             </Text>
//           </View>
//         </View>
//       ) : null}

//       {/* PLAN REQUIREMENT BANNER */}

//       <View style={styles.planBanner}>
//         <Icon name="info-outline" size={18} color={PRIMARY_COLOR} />

//         <View style={{ flex: 1, marginLeft: 8 }}>
//           <Text style={styles.planBannerTitle}>
//             {planTypeState === "Accelerated"
//               ? "Fast Track Plan"
//               : "Normal Plan"}{" "}
//             · select {requiredSlots} slot
//             {requiredSlots > 1 ? "s" : ""} per tutor
//           </Text>

//           <Text style={styles.planBannerText}>
//             Only tutors with at least {requiredSlots} common free weekly
//             slot{requiredSlots > 1 ? "s" : ""} are shown. Tap{" "}
//             {requiredSlots} common slot{requiredSlots > 1 ? "s" : ""} on a
//             tutor card to build the weekly schedule, then send the request.
//           </Text>
//         </View>
//       </View>

//       {/* SELECTED TUTORS */}

//       {selectedTutors.length > 0 && (
//         <View style={styles.selectionBar}>
//           <View style={{ flex: 1 }}>
//             <Text style={styles.selectionTitle}>
//               {selectedTutors.length} Tutor(s) Selected
//             </Text>

//             <Text style={styles.mutedText}>
//               {requiredSlots} slot(s) per week per tutor
//             </Text>
//           </View>

//           <TouchableOpacity
//             style={styles.clearButton}
//             onPress={clearSelectedTutors}
//           >
//             <Icon name="delete-outline" size={19} color="#64748B" />
//           </TouchableOpacity>

//           <TouchableOpacity
//             style={styles.continueButton}
//             onPress={openRequestModal}
//           >
//             <Text style={styles.continueText}>Continue</Text>
//             <Icon name="arrow-forward" size={17} color="#FFFFFF" />
//           </TouchableOpacity>
//         </View>
//       )}


//       {/* TUTOR LIST */}

//       {loading ? (
//         <View style={styles.centerContainer}>
//           <ActivityIndicator
//             size="large"
//             color={PRIMARY_COLOR}
//           />
//           <Text style={styles.mutedText}>
//             Finding tutors nearby...
//           </Text>
//         </View>
//       ) : (
//         <FlatList
//           data={filteredTutors}
//           keyExtractor={(item) => String(item.id)}
//           renderItem={renderTutor}
//           extraData={selectedTutors}
//           showsVerticalScrollIndicator={false}
//           keyboardShouldPersistTaps="handled"
//           contentContainerStyle={styles.listContent}
//           ListEmptyComponent={
//             <View style={styles.emptyContainer}>
//               <Icon name="search-off" size={42} color="#94A3B8" />
//               <Text style={styles.emptyTitle}>
//                 No Tutors Available
//               </Text>
//               <Text style={styles.mutedText}>
//                 Try changing your search or sort option.
//               </Text>
//             </View>
//           }
//         />
//       )}

//       {/* ================================================= */}
//       {/* REQUEST MODAL */}
//       {/* ================================================= */}

//       <Modal
//         visible={requestModal}
//         transparent
//         animationType="slide"
//         onRequestClose={closeRequestModal}
//       >
//         <View style={styles.modalOverlay}>
//           <View style={styles.modalCard}>
//             <View style={styles.modalHeader}>
//               <View>
//                 <Text style={styles.modalTitle}>
//                   Class Request
//                 </Text>
//                 <Text style={styles.mutedText}>
//                   {selectedTutors.length} tutor(s) selected
//                 </Text>
//               </View>

//               <TouchableOpacity
//                 onPress={closeRequestModal}
//                 disabled={requestLoading}
//               >
//                 <Icon name="close" size={23} color="#64748B" />
//               </TouchableOpacity>
//             </View>

//             <ScrollView
//               contentContainerStyle={styles.modalBody}
//               showsVerticalScrollIndicator={false}
//               keyboardShouldPersistTaps="handled"
//             >
              
//             {/* SELECTED TUTORS */}

//             <Text style={styles.fieldLabel}>
//               Selected Tutors & Individual Schedules
//             </Text>

//             {selectedTutors.map((tutor, index) => (
//               <View
//                 key={`${tutor.tutor_id}-${index}`}
//                 style={styles.selectedTutorRow}
//               >
//                 <View style={{ flex: 1 }}>
//                   <Text style={styles.teacherName}>
//                     {index + 1}. {tutor.tutor_name}
//                   </Text>

//                   <Text style={styles.mutedText}>
//                     {tutor.institute || "Institute unavailable"}
//                   </Text>

//                   <View style={{ marginTop: 6 }}>
//                     {(tutor.slots || []).map((slot, slotIndex) => (
//                       <Text
//                         key={`${slot.day}-${slot.time}-${slotIndex}`}
//                         style={styles.infoText}
//                       >
//                         Slot {slotIndex + 1}: {slot.day} · {slot.time}
//                       </Text>
//                     ))}
//                   </View>
//                 </View>

//                 <TouchableOpacity
//                   disabled={requestLoading}
//                   onPress={() => removeTutorCompletely(tutor.tutor_id)}
//                 >
//                   <Icon name="close" size={20} color="#64748B" />
//                 </TouchableOpacity>
//               </View>
//             ))}

//             {/* INDIVIDUAL SCHEDULE NOTICE */}

//             <View style={styles.summaryCard}>
//               <Text style={styles.fieldLabel}>
//                 Request Queue
//               </Text>

//               <Text style={styles.infoText}>
//                 Total selected tutors: {selectedTutors.length}
//               </Text>

//               <Text style={styles.infoText}>
//                 First tutor: {selectedTutors[0]?.tutor_name || "N/A"}
//               </Text>

//               <Text style={styles.infoText}>
//                 Each tutor receives their own selected day and time.
//               </Text>
//             </View>

//             <View style={styles.notice}>
//               <Icon
//                 name="info-outline"
//                 size={19}
//                 color={PRIMARY_COLOR}
//               />

//               <Text style={styles.noticeText}>
//                 The first selected tutor receives your request first.
//                 If they reject or do not accept within 2 minutes,
//                 the request moves to the next selected tutor.
//                 Each tutor keeps their own selected schedule.
//               </Text>
//             </View>


//               {/* SLOT */}

//               <View style={styles.summaryCard}>
//                 <Text style={styles.fieldLabel}>
//                   Weekly Schedule ({requiredSlots} slot
//                   {requiredSlots > 1 ? "s" : ""} per week per tutor)
//                 </Text>

//                 {selectedTutors.map((tutor, tutorIndex) => (
//                   <View
//                     key={`${tutor.tutor_id}-${tutorIndex}`}
//                     style={{ marginTop: 6 }}
//                   >
//                     <Text style={styles.infoText}>
//                       {tutorIndex + 1}. {tutor.tutor_name}
//                     </Text>

//                     {(tutor.slots || []).map((slot, slotIndex) => (
//                       <Text
//                         key={`${slot.day}-${slot.time}-${slotIndex}`}
//                         style={styles.mutedText}
//                       >
//                         {"   "}Slot {slotIndex + 1}: {slot.day} ·{" "}
//                         {slot.time}
//                       </Text>
//                     ))}
//                   </View>
//                 ))}
//               </View>

//               <View style={styles.notice}>
//                 <Icon name="info-outline" size={19} color={PRIMARY_COLOR} />

//                 <Text style={styles.noticeText}>
//                   The first selected tutor receives your request first.
//                   If they do not accept within 2 minutes, the request
//                   moves to the next selected tutor.
//                 </Text>
//               </View>

//               {/* LEARNING MODE */}

//               {/* <Text style={styles.fieldLabel}>
//                 Learning Mode
//               </Text>

//               <View style={styles.segmentedControl}>
//                 {["FullTime", "SpecificTime"].map((mode) => (
//                   <TouchableOpacity
//                     key={mode}
//                     disabled={requestLoading}
//                     style={[
//                       styles.segmentButton,
//                       learningMode === mode &&
//                         styles.segmentButtonActive,
//                     ]}
//                     onPress={() => setLearningMode(mode)}
//                   >
//                     <Text
//                       style={[
//                         styles.segmentText,
//                         learningMode === mode &&
//                           styles.segmentTextActive,
//                       ]}
//                     >
//                       {mode === "FullTime"
//                         ? "Full Time"
//                         : "Specific Time"}
//                     </Text>
//                   </TouchableOpacity>
//                 ))}
//               </View>

//               {learningMode === "SpecificTime" && (
//                 <View style={styles.durationSection}>
//                   <Text style={styles.fieldLabel}>
//                     Learning Duration
//                   </Text>

//                   <TextInput
//                     style={styles.textInput}
//                     placeholder="Enter duration e.g. 4"
//                     placeholderTextColor="#94A3B8"
//                     keyboardType="numeric"
//                     value={learningDuration}
//                     onChangeText={setLearningDuration}
//                     editable={!requestLoading}
//                   />

//                   <Text style={styles.fieldLabel}>
//                     Duration Unit
//                   </Text>

//                   <View style={styles.chipContainer}>
//                     {DURATION_UNITS.map((unit) => (
//                       <TouchableOpacity
//                         key={unit}
//                         disabled={requestLoading}
//                         style={[
//                           styles.chip,
//                           learningDurationUnit === unit &&
//                             styles.chipActive,
//                         ]}
//                         onPress={() =>
//                           setLearningDurationUnit(unit)
//                         }
//                       >
//                         <Text
//                           style={[
//                             styles.chipText,
//                             learningDurationUnit === unit &&
//                               styles.chipTextActive,
//                           ]}
//                         >
//                           {unit}
//                         </Text>
//                       </TouchableOpacity>
//                     ))}
//                   </View>
//                 </View>
//               )} */}

//               <Text style={styles.fieldLabel}>Enrolled course plan</Text>
//               <Text style={styles.helperText}>
//                 {planType === "Accelerated" ? "Fast track" : "Normal"}: {params.planWeeks} weeks · {params.planClassesPerWeek} class(es) per week · 16 classes total.
//                 The saved plan will be used for this request. Matching weekly availability is required.
//               </Text>

//               {/* SUBMIT */}

//               <TouchableOpacity
//                 style={[
//                   styles.submitButton,
//                   requestLoading && { opacity: 0.6 },
//                 ]}
//                 disabled={requestLoading}
//                 onPress={sendRequest}
//               >
//                 {requestLoading ? (
//                   <ActivityIndicator color="#FFFFFF" />
//                 ) : (
//                   <>
//                     <Icon
//                       name="send"
//                       size={18}
//                       color="#FFFFFF"
//                     />
//                     <Text style={styles.submitButtonText}>
//                       Send Request to {selectedTutors.length} Tutor(s)
//                     </Text>
//                   </>
//                 )}
//               </TouchableOpacity>

//               <TouchableOpacity
//                 style={styles.cancelButton}
//                 disabled={requestLoading}
//                 onPress={closeRequestModal}
//               >
//                 <Text style={styles.cancelButtonText}>
//                   Cancel
//                 </Text>
//               </TouchableOpacity>
//             </ScrollView>
//           </View>
//         </View>
//       </Modal>
//     </SafeAreaView>
//   );
// };

// // =====================================================
// // STYLES
// // =====================================================

// const styles = StyleSheet.create({
//   container: {
//     flex: 1,
//     backgroundColor: "#F8FAFC",
//   },

//   topBar: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//     paddingHorizontal: 16,
//     paddingVertical: 12,
//     backgroundColor: "#FFFFFF",
//     borderBottomWidth: 1,
//     borderBottomColor: "#F1F5F9",
//   },

//   backButton: {
//     width: 40,
//     height: 40,
//     borderRadius: 20,
//     backgroundColor: "#F1F5F9",
//     alignItems: "center",
//     justifyContent: "center",
//   },

//   headerSubtitle: {
//     fontSize: 11,
//     color: "#64748B",
//     fontWeight: "600",
//   },

//   headerTitle: {
//     fontSize: 16,
//     color: "#0F172A",
//     fontWeight: "700",
//     marginTop: 3,
//   },

//   searchContainer: {
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: "#FFFFFF",
//     borderRadius: 12,
//     marginHorizontal: 16,
//     marginTop: 12,
//     marginBottom: 8,
//     paddingHorizontal: 14,
//     height: 46,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//   },

//   searchInput: {
//     flex: 1,
//     marginLeft: 10,
//     fontSize: 14,
//     color: "#0F172A",
//   },

//   sortSection: {
//     paddingHorizontal: 13,
//     paddingBottom: 12,
//   },

//   sortLabel: {
//     fontSize: 13,
//     fontWeight: "700",
//     color: "#334155",
//     marginBottom: 8,
//   },

//   sortRow: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//   },

//   sortButton: {
//     flex: 1,
//     marginHorizontal: 3,
//     height: 37,
//     borderRadius: 20,
//     borderWidth: 1,
//     borderColor: "#CBD5E1",
//     backgroundColor: "#F1F5F9",
//     alignItems: "center",
//     justifyContent: "center",
//   },

//   sortButtonActive: {
//     backgroundColor: PRIMARY_COLOR,
//     borderColor: PRIMARY_COLOR,
//   },

//   sortButtonText: {
//     color: "#475569",
//     fontSize: 11,
//     fontWeight: "600",
//   },

//   sortButtonTextActive: {
//     color: "#FFFFFF",
//   },

//   selectionBar: {
//     marginHorizontal: 16,
//     marginBottom: 10,
//     padding: 10,
//     backgroundColor: "#FFFFFF",
//     borderWidth: 1,
//     borderColor: "#D1FAE5",
//     borderRadius: 12,
//     flexDirection: "row",
//     alignItems: "center",
//   },

//   selectionTitle: {
//     color: "#0F172A",
//     fontWeight: "700",
//     fontSize: 13,
//   },

//   clearButton: {
//     width: 36,
//     height: 36,
//     backgroundColor: "#F1F5F9",
//     borderRadius: 18,
//     alignItems: "center",
//     justifyContent: "center",
//     marginHorizontal: 5,
//   },

//   continueButton: {
//     flexDirection: "row",
//     backgroundColor: PRIMARY_COLOR,
//     height: 36,
//     paddingHorizontal: 11,
//     borderRadius: 9,
//     alignItems: "center",
//     justifyContent: "center",
//   },

//   continueText: {
//     color: "#FFFFFF",
//     fontSize: 12,
//     fontWeight: "700",
//     marginRight: 5,
//   },

//   centerContainer: {
//     flex: 1,
//     justifyContent: "center",
//     alignItems: "center",
//     gap: 12,
//   },

//   listContent: {
//     paddingHorizontal: 16,
//     paddingBottom: 40,
//   },

//   card: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 16,
//     padding: 15,
//     marginBottom: 15,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     elevation: 2,
//   },

//   cardSelected: {
//     borderColor: PRIMARY_COLOR,
//     borderWidth: 2,
//   },

//   recommendedCard: {
//     borderColor: "#F59E0B",
//     borderWidth: 2,
//   },

//   recommendedBadge: {
//     alignSelf: "flex-start",
//     backgroundColor: "#FFFBEB",
//     borderRadius: 10,
//     paddingHorizontal: 8,
//     paddingVertical: 3,
//     marginBottom: 9,
//   },

//   recommendedBadgeText: {
//     color: "#B45309",
//     fontSize: 11,
//     fontWeight: "800",
//   },

//   recommendationBanner: {
//     marginHorizontal: 16,
//     marginBottom: 10,
//     padding: 12,
//     borderRadius: 11,
//     backgroundColor: "#FFFBEB",
//     borderWidth: 1,
//     borderColor: "#FDE68A",
//     flexDirection: "row",
//     alignItems: "flex-start",
//   },

//   recommendationTitle: {
//     color: "#92400E",
//     fontSize: 13,
//     fontWeight: "800",
//   },

//   recommendationText: {
//     color: "#A16207",
//     fontSize: 12,
//     lineHeight: 17,
//     marginTop: 3,
//   },

//   cardHeader: {
//     flexDirection: "row",
//     alignItems: "center",
//   },

//   avatar: {
//     width: 44,
//     height: 44,
//     borderRadius: 22,
//     backgroundColor: "#E0F2FE",
//     alignItems: "center",
//     justifyContent: "center",
//   },

//   avatarText: {
//     fontSize: 18,
//     fontWeight: "700",
//     color: PRIMARY_COLOR,
//   },

//   tutorName: {
//     fontSize: 16,
//     fontWeight: "700",
//     color: "#0F172A",
//   },

//   ratingRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     marginTop: 3,
//     gap: 4,
//   },

//   ratingText: {
//     fontSize: 13,
//     fontWeight: "700",
//     color: "#0F172A",
//   },

//   infoRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     marginTop: 9,
//   },

//   infoText: {
//     fontSize: 12,
//     color: "#475569",
//     marginLeft: 7,
//     flex: 1,
//   },

//   feeText: {
//     color: PRIMARY_COLOR,
//     fontSize: 13,
//     fontWeight: "700",
//     marginLeft: 7,
//   },

//   extraSection: {
//     marginTop: 12,
//     padding: 11,
//     backgroundColor: "#F8FAFC",
//     borderRadius: 11,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//   },

//   sectionHeading: {
//     flexDirection: "row",
//     alignItems: "center",
//     marginBottom: 8,
//   },

//   sectionTitle: {
//     fontSize: 13,
//     fontWeight: "700",
//     color: "#334155",
//     marginLeft: 7,
//   },

//   teacherItem: {
//     flexDirection: "row",
//     alignItems: "flex-start",
//     borderTopWidth: 1,
//     borderTopColor: "#E2E8F0",
//     paddingVertical: 8,
//   },

//   teacherName: {
//     fontSize: 13,
//     color: "#0F172A",
//     fontWeight: "700",
//   },

//   smallText: {
//     fontSize: 11,
//     color: "#64748B",
//     marginTop: 3,
//   },

//   mutedText: {
//     fontSize: 11,
//     color: "#64748B",
//     marginTop: 3,
//   },

//   chipContainer: {
//     flexDirection: "row",
//     flexWrap: "wrap",
//     gap: 7,
//   },

//   chip: {
//     backgroundColor: "#E0F2FE",
//     paddingHorizontal: 10,
//     paddingVertical: 7,
//     borderRadius: 8,
//     alignItems: "center",
//     justifyContent: "center",
//     borderWidth: 1,
//     borderColor: "#BAE6FD",
//   },

//   chipActive: {
//     backgroundColor: "#E8F5F2",
//     borderColor: PRIMARY_COLOR,
//   },

//   chipText: {
//     color: "#075985",
//     fontSize: 12,
//     fontWeight: "600",
//   },

//   chipTextActive: {
//     color: PRIMARY_COLOR,
//   },

//   labBadge: {
//     flexDirection: "row",
//     alignItems: "center",
//     padding: 9,
//     borderRadius: 8,
//   },

//   slotCard: {
//     marginTop: 12,
//     padding: 12,
//     borderWidth: 1,
//     borderRadius: 11,
//   },

//   slotCardSelected: {
//     borderWidth: 2,
//     borderColor: PRIMARY_COLOR,
//     backgroundColor: "#ECFDF5",
//   },

//   planProgressRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     marginTop: 10,
//   },

//   planProgressText: {
//     marginLeft: 7,
//     fontSize: 12,
//     fontWeight: "700",
//     color: PRIMARY_COLOR,
//   },

//   planBanner: {
//     flexDirection: "row",
//     alignItems: "flex-start",
//     backgroundColor: "#ECFDF5",
//     borderWidth: 1,
//     borderColor: "#A7F3D0",
//     borderRadius: 12,
//     padding: 12,
//     marginHorizontal: 16,
//     marginTop: 8,
//   },

//   planBannerTitle: {
//     fontSize: 13,
//     fontWeight: "800",
//     color: "#065F46",
//   },

//   planBannerText: {
//     fontSize: 11.5,
//     color: "#047857",
//     marginTop: 3,
//     lineHeight: 16,
//   },

//   warningText: {
//     color: "#B45309",
//     fontSize: 11,
//     marginTop: 8,
//   },

//   mainButton: {
//     backgroundColor: PRIMARY_COLOR,
//     height: 44,
//     borderRadius: 10,
//     flexDirection: "row",
//     justifyContent: "center",
//     alignItems: "center",
//     marginTop: 13,
//   },

//   mainButtonText: {
//     color: "#FFFFFF",
//     fontWeight: "700",
//     fontSize: 13,
//     marginLeft: 7,
//   },

//   emptyContainer: {
//     alignItems: "center",
//     paddingVertical: 50,
//   },

//   emptyTitle: {
//     fontSize: 16,
//     fontWeight: "700",
//     color: "#0F172A",
//     marginTop: 12,
//   },

//   modalOverlay: {
//     flex: 1,
//     backgroundColor: "rgba(15,23,42,0.55)",
//     justifyContent: "center",
//     padding: 16,
//   },

//   modalCard: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 18,
//     maxHeight: "92%",
//     overflow: "hidden",
//   },

//   modalHeader: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//     alignItems: "center",
//     padding: 17,
//     borderBottomWidth: 1,
//     borderBottomColor: "#E2E8F0",
//   },

//   modalTitle: {
//     fontSize: 18,
//     fontWeight: "700",
//     color: "#0F172A",
//   },

//   modalBody: {
//     padding: 17,
//     paddingBottom: 25,
//   },

//   selectedTutorRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     padding: 11,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     borderRadius: 9,
//     backgroundColor: "#F8FAFC",
//     marginBottom: 7,
//   },

//   summaryCard: {
//     padding: 12,
//     borderRadius: 10,
//     backgroundColor: "#F8FAFC",
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     marginVertical: 12,
//   },

//   fieldLabel: {
//     fontSize: 13,
//     color: "#334155",
//     fontWeight: "700",
//     marginTop: 12,
//     marginBottom: 8,
//   },

//   notice: {
//     flexDirection: "row",
//     alignItems: "flex-start",
//     padding: 11,
//     borderRadius: 9,
//     backgroundColor: "#F0FDFA",
//     borderWidth: 1,
//     borderColor: "#CCFBF1",
//     marginVertical: 12,
//   },

//   noticeText: {
//     flex: 1,
//     marginLeft: 8,
//     fontSize: 12,
//     lineHeight: 18,
//     color: "#115E59",
//   },

//   successNotice: {
//     flexDirection: "row",
//     alignItems: "flex-start",
//     backgroundColor: "#DCFCE7",
//     padding: 11,
//     borderRadius: 9,
//     marginBottom: 12,
//   },

//   successNoticeText: {
//     flex: 1,
//     marginLeft: 8,
//     fontSize: 12,
//     color: "#166534",
//     lineHeight: 17,
//   },

//   helperText: {
//     fontSize: 11,
//     color: "#64748B",
//     lineHeight: 17,
//     marginBottom: 10,
//   },

//   segmentedControl: {
//     flexDirection: "row",
//     backgroundColor: "#F1F5F9",
//     borderRadius: 10,
//     padding: 3,
//     marginVertical: 9,
//   },

//   segmentButton: {
//     flex: 1,
//     paddingVertical: 11,
//     alignItems: "center",
//     borderRadius: 8,
//   },

//   segmentButtonActive: {
//     backgroundColor: "#FFFFFF",
//     elevation: 2,
//   },

//   segmentText: {
//     color: "#64748B",
//     fontSize: 13,
//     fontWeight: "600",
//   },

//   segmentTextActive: {
//     color: PRIMARY_COLOR,
//     fontWeight: "700",
//   },

//   durationSection: {
//     marginTop: 5,
//     marginBottom: 12,
//   },

//   textInput: {
//     height: 45,
//     borderWidth: 1,
//     borderColor: "#CBD5E1",
//     borderRadius: 9,
//     paddingHorizontal: 12,
//     fontSize: 14,
//     color: "#0F172A",
//     marginBottom: 10,
//     backgroundColor: "#FFFFFF",
//   },

//   submitButton: {
//     backgroundColor: PRIMARY_COLOR,
//     minHeight: 47,
//     borderRadius: 10,
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//     marginTop: 16,
//     gap: 8,
//   },

//   submitButtonText: {
//     color: "#FFFFFF",
//     fontWeight: "700",
//     fontSize: 13,
//   },

//   cancelButton: {
//     height: 43,
//     justifyContent: "center",
//     alignItems: "center",
//     marginTop: 5,
//   },

//   cancelButtonText: {
//     fontSize: 14,
//     fontWeight: "600",
//     color: "#64748B",
//   },
// });

// export default StudentFindTutor;



































































































// // import React, { useEffect, useMemo, useState } from "react";
// // import {
// //   View,
// //   Text,
// //   StyleSheet,
// //   SafeAreaView,
// //   TextInput,
// //   FlatList,
// //   TouchableOpacity,
// //   ActivityIndicator,
// //   Alert,
// //   Modal,
// //   ScrollView,
// //   StatusBar,
// //   Platform,
// // } from "react-native";

// // import Icon from "react-native-vector-icons/MaterialIcons";
// // import AsyncStorage from "@react-native-async-storage/async-storage";

// // import colors from "../utils/colors";
// // import {BASE_URL, apiFetch} from "../../config/api";

// // const PRIMARY_COLOR = colors?.primary || "#1E8E7E";

// // const DURATION_UNITS = ["Days", "Weeks", "Months"];

// // const SORT_OPTIONS = [
// //   { key: "institute", label: "Institute" },
// //   { key: "feedback", label: "Feedback" },
// //   { key: "grade", label: "Grade" },
// //   { key: "fee", label: "Fee" },
// // ];

// // const StudentFindTutor = ({ navigation, route }) => {
// //   const params = route?.params || {};

// //   const {
// //     courseId,
// //     courseName,
// //     userLat,
// //     userLng,
// //   } = params;

// //   // Admin's original course settings, if supplied by previous screen.
// //   const standardDurationWeeks = Number(
// //     params.standardDurationWeeks ??
// //     params.standard_duration_weeks ??
// //     0
// //   );

// //   const standardClassesPerWeek = Number(
// //     params.standardClassesPerWeek ??
// //     params.standard_classes_per_week ??
// //     0
// //   );

// //   const hasStandardPlan =
// //     Number.isInteger(standardDurationWeeks) &&
// //     standardDurationWeeks > 0 &&
// //     Number.isInteger(standardClassesPerWeek) &&
// //     standardClassesPerWeek > 0;

// //   const originalTotalClasses = hasStandardPlan
// //     ? standardDurationWeeks * standardClassesPerWeek
// //     : null;

// //   // =====================================================
// //   // STATES
// //   // =====================================================

// //   const [tutorsData, setTutorsData] = useState([]);
// //   const [loading, setLoading] = useState(true);
// //   const [search, setSearch] = useState("");
// //   const [sortBy, setSortBy] = useState("feedback");

// //   const [selectedTutors, setSelectedTutors] = useState([]);
// //   const [selectedRequestDay, setSelectedRequestDay] = useState("");
// //   const [selectedRequestTime, setSelectedRequestTime] = useState("");

// //   const [requestModal, setRequestModal] = useState(false);
// //   const [requestLoading, setRequestLoading] = useState(false);

// //   const [learningMode, setLearningMode] = useState("FullTime");
// //   const [learningDuration, setLearningDuration] = useState("");
// //   const [learningDurationUnit, setLearningDurationUnit] =
// //     useState("Weeks");

// //   const planType = params.planType;

// //   // Number of weekly slots each tutor must be selected
// //   // for (1 / 2 / 4 according to the enrolled course
// //   // plan). Initialized from the previous screen and
// //   // refreshed from the search API response.
// //   const [requiredSlots, setRequiredSlots] = useState(
// //     Number(params.planClassesPerWeek) > 0
// //       ? Number(params.planClassesPerWeek)
// //       : 1
// //   );

// //   const [planTypeState, setPlanTypeState] = useState(
// //     params.planType || "Normal"
// //   );

// //   // =====================================================
// //   // FETCH VISITING TUTORS
// //   // =====================================================

// //   useEffect(() => {
// //     fetchTutors(sortBy);
// //     // eslint-disable-next-line react-hooks/exhaustive-deps
// //   }, [sortBy, courseId, userLat, userLng]);

// //   const fetchTutors = async (selectedSort = "feedback") => {
// //     try {
// //       setLoading(true);

// //       if (!courseId || userLat == null || userLng == null) {
// //         setTutorsData([]);
// //         Alert.alert(
// //           "Missing Information",
// //           "Course or student location is missing."
// //         );
// //         return;
// //       }

// //       const latitude = Number(userLat);
// //       const longitude = Number(userLng);

// //       if (
// //         !Number.isFinite(latitude) ||
// //         !Number.isFinite(longitude) ||
// //         latitude < -90 ||
// //         latitude > 90 ||
// //         longitude < -180 ||
// //         longitude > 180
// //       ) {
// //         setTutorsData([]);
// //         Alert.alert(
// //           "Invalid Location",
// //           "Please provide a valid student location."
// //         );
// //         return;
// //       }

// //       const token = await AsyncStorage.getItem("token");

// //       if (!token) {
// //         setTutorsData([]);
// //         Alert.alert(
// //           "Authentication Error",
// //           "Your session has expired. Please login again."
// //         );
// //         return;
// //       }

// //       const url =
// //         `${BASE_URL}/Student/search-by-time-location-visiting-tutor` +
// //         `?userLat=${encodeURIComponent(latitude)}` +
// //         `&userLng=${encodeURIComponent(longitude)}` +
// //         `&courseId=${encodeURIComponent(courseId)}` +
// //         `&sortBy=${encodeURIComponent(selectedSort)}`;

// //       console.log("SEARCH VISITING TUTORS:", url);

// //       const response = await apiFetch(url, {
// //         method: "GET",
// //         headers: {
// //           Accept: "application/json",
// //           Authorization: `Bearer ${token}`,
// //         },
// //       });

// //       const responseText = await response.text();

// //       let data = {};

// //       try {
// //         data = responseText ? JSON.parse(responseText) : {};
// //       } catch {
// //         data = { message: responseText };
// //       }

// //       console.log("SEARCH STATUS:", response.status);
// //       console.log("SEARCH RESPONSE:", data);

// //       if (!response.ok) {
// //         setTutorsData([]);
// //         Alert.alert(
// //           "Search Failed",
// //           data?.message || "Unable to find available tutors."
// //         );
// //         return;
// //       }

// //       setTutorsData(
// //         Array.isArray(data?.tutors) ? data.tutors : []
// //       );

// //       // Plan requirement returned by the backend
// //       // (authoritative source of truth).

// //       if (Number(data?.required_slots_per_week) > 0) {
// //         setRequiredSlots(
// //           Number(data.required_slots_per_week)
// //         );
// //       }

// //       if (data?.plan_type) {
// //         setPlanTypeState(data.plan_type);
// //       }
// //     } catch (error) {
// //       console.log("FETCH TUTORS ERROR:", error);
// //       setTutorsData([]);

// //       Alert.alert(
// //         "Connection Error",
// //         "Unable to connect to the server. Please try again."
// //       );
// //     } finally {
// //       setLoading(false);
// //     }
// //   };

// //   // =====================================================
// //   // HELPERS
// //   // =====================================================

// //   const getInstitute = (item) =>
// //     item?.institute || "Institute unavailable";

// //   const getGrade = (item) => item?.grade || "N/A";

// //   const getHourlyRate = (item) => {
// //     const value = Number(item?.hourly_rate ?? 0);
// //     return Number.isFinite(value) ? value : 0;
// //   };

// //   const getRating = (item) => {
// //     const value = Number(item?.average_rating ?? 0);
// //     return Number.isFinite(value) ? value : 0;
// //   };

// //   const getReviewCount = (item) => {
// //     const value = Number(item?.total_reviews ?? 0);
// //     return Number.isFinite(value) ? value : 0;
// //   };

// //   const getDistance = (item) => {
// //     const value = Number(item?.distance ?? 0);
// //     return Number.isFinite(value) ? value : 0;
// //   };

// //   const getPreviousTeachers = (item) =>
// //     Array.isArray(item?.previous_teachers)
// //       ? item.previous_teachers
// //       : [];

// //   const getProgrammingLanguages = (item) =>
// //     Array.isArray(item?.programming_languages)
// //       ? item.programming_languages
// //       : [];

// //   const isTutorSelected = (tutorId) =>
// //     selectedTutors.some(
// //       (tutor) => Number(tutor.tutor_id) === Number(tutorId)
// //     );

// //   const getTutorSelectedSlots = (tutorId) => {
// //     const tutor = selectedTutors.find(
// //       (tutor) => Number(tutor.tutor_id) === Number(tutorId)
// //     );

// //     return tutor?.slots || [];
// //   };

// //   const isSlotSelected = (tutorId, day, time) =>
// //     getTutorSelectedSlots(tutorId).some(
// //       (slot) =>
// //         String(slot.day || "").trim() ===
// //           String(day || "").trim() &&
// //         String(slot.time || "").trim() ===
// //           String(time || "").trim()
// //     );

// //   const clearSelectedTutors = () => {
// //     setSelectedTutors([]);
// //     setSelectedRequestDay("");
// //     setSelectedRequestTime("");
// //     setRequestModal(false);
// //   };

// //   // Removes a tutor and ALL their selected slots
// //   // (used by the request modal's remove button).
// //   const removeTutorCompletely = (tutorId) => {
// //     const remaining = selectedTutors.filter(
// //       (tutor) => Number(tutor.tutor_id) !== Number(tutorId)
// //     );

// //     setSelectedTutors(remaining);

// //     setSelectedRequestDay(remaining[0]?.slots?.[0]?.day || "");
// //     setSelectedRequestTime(remaining[0]?.slots?.[0]?.time || "");
// //   };


// //   const resetRequestFields = () => {
// //     setLearningMode("FullTime");
// //     setLearningDuration("");
// //     setLearningDurationUnit("Weeks");
// //   };

// //   // =====================================================
// //   // SELECT / UNSELECT TUTOR
// //   // =====================================================

  
// // const toggleTutorSelection = (item) => {
// //   const tutorId = Number(item?.tutor_id);

// //   if (!Number.isInteger(tutorId) || tutorId <= 0) {
// //     Alert.alert("Error", "Invalid tutor selected.");
// //     return;
// //   }

// //   const itemDay = String(item?.day || "").trim();
// //   const itemTime = String(item?.time || "").trim();

// //   if (!itemDay || !itemTime) {
// //     Alert.alert(
// //       "Invalid Schedule",
// //       "Tutor day or time is missing."
// //     );
// //     return;
// //   }

// //   if (item?.is_available === false) {
// //     Alert.alert(
// //       "Tutor Unavailable",
// //       item?.availability_message ||
// //         "This tutor is unavailable for this slot."
// //     );
// //     return;
// //   }

// //   const alreadySelected = isTutorSelected(tutorId);

// //   // =========================================
// //   // CASE 1: SLOT ALREADY SELECTED -> REMOVE IT
// //   // =========================================

// //   if (alreadySelected && isSlotSelected(tutorId, itemDay, itemTime)) {
// //     const remaining = selectedTutors
// //       .map((tutor) =>
// //         Number(tutor.tutor_id) === tutorId
// //           ? {
// //               ...tutor,
// //               slots: tutor.slots.filter(
// //                 (slot) =>
// //                   String(slot.day || "").trim() !== itemDay ||
// //                   String(slot.time || "").trim() !== itemTime
// //               ),
// //             }
// //           : tutor
// //       )
// //       .filter((tutor) => (tutor.slots || []).length > 0);

// //     setSelectedTutors(remaining);

// //     // Keep first tutor schedule for compatibility
// //     setSelectedRequestDay(remaining[0]?.slots?.[0]?.day || "");
// //     setSelectedRequestTime(remaining[0]?.slots?.[0]?.time || "");

// //     if (remaining.length === 0) {
// //       setRequestModal(false);
// //     }

// //     return;
// //   }

// //   // ==================================================
// //   // CASE 2: TUTOR SELECTED, NEW SLOT -> RESPECT PLAN LIMIT
// //   // ==================================================

// //   if (alreadySelected) {
// //     const currentSlots = getTutorSelectedSlots(tutorId);

// //     if (currentSlots.length >= requiredSlots) {
// //       Alert.alert(
// //         "Plan Limit Reached",
// //         `Your plan allows exactly ${requiredSlots} slot(s) per week for this tutor. Remove a selected slot first to choose a different one.`
// //       );
// //       return;
// //     }

// //     setSelectedTutors((previous) =>
// //       previous.map((tutor) =>
// //         Number(tutor.tutor_id) === tutorId
// //           ? {
// //               ...tutor,
// //               slots: [
// //                 ...tutor.slots,
// //                 { day: itemDay, time: itemTime },
// //               ],
// //             }
// //           : tutor
// //       )
// //     );

// //     return;
// //   }

// //   // ==================================================
// //   // CASE 3: TUTOR NOT SELECTED YET -> SELECT WITH THIS SLOT
// //   // ==================================================

// //   const selectedTutor = {
// //     tutor_id: tutorId,
// //     tutor_name: item?.tutor_name || "Tutor",
// //     location: item?.location || "",
// //     distance: item?.distance ?? 0,
// //     tutor_radius: item?.tutor_radius ?? 0,
// //     institute: item?.institute || "",
// //     grade: item?.grade || "",
// //     hourly_rate: item?.hourly_rate ?? 0,
// //     average_rating: item?.average_rating ?? 0,
// //     total_reviews: item?.total_reviews ?? 0,
// //     lab_completed: item?.lab_completed === true,
// //     previous_teachers: getPreviousTeachers(item),
// //     programming_languages: getProgrammingLanguages(item),

// //     // ALL weekly slots selected for this tutor.
// //     // More slots are added by tapping other slot cards.
// //     slots: [{ day: itemDay, time: itemTime }],

// //     is_available: item?.is_available !== false,
// //   };

// //   setSelectedTutors((previous) => {
// //     const updated = [...previous, selectedTutor];

// //     // Keep first tutor schedule for compatibility
// //     setSelectedRequestDay(updated[0]?.slots?.[0]?.day || "");
// //     setSelectedRequestTime(updated[0]?.slots?.[0]?.time || "");

// //     return updated;
// //   });
// // };


// //   // =====================================================
// //   // REQUEST MODAL
// //   // =====================================================

  
// // const openRequestModal = () => {
// //   if (selectedTutors.length === 0) {
// //     Alert.alert(
// //       "Select Tutor",
// //       "Please select at least one tutor."
// //     );
// //     return;
// //   }

// //   const invalidTutor = selectedTutors.find(
// //     (tutor) =>
// //       !tutor.tutor_id ||
// //       !Array.isArray(tutor.slots) ||
// //       tutor.slots.length !== requiredSlots ||
// //       tutor.slots.some(
// //         (slot) =>
// //           !String(slot?.day || "").trim() ||
// //           !String(slot?.time || "").trim()
// //       )
// //   );

// //   if (invalidTutor) {
// //     Alert.alert(
// //       "Missing Slots",
// //       `Your plan requires exactly ${requiredSlots} slot(s) per week for ${invalidTutor.tutor_name || "each tutor"}. Currently selected: ${(invalidTutor.slots || []).length}.`
// //     );
// //     return;
// //   }

// //   resetRequestFields();
// //   setRequestModal(true);
// // };


// //   const closeRequestModal = () => {
// //     if (requestLoading) return;

// //     setRequestModal(false);
// //     resetRequestFields();
// //   };

// //   // =====================================================
// //   // DATE VALIDATION
// //   // =====================================================

// //   const validateStartDate = (dateString) => {
// //     const value = String(dateString || "").trim();

// //     const match = value.match(
// //       /^(\d{4})-(\d{2})-(\d{2})$/
// //     );

// //     if (!match) {
// //       return {
// //         valid: false,
// //         message: "Enter date in YYYY-MM-DD format.",
// //       };
// //     }

// //     const year = Number(match[1]);
// //     const month = Number(match[2]);
// //     const day = Number(match[3]);

// //     const parsed = new Date(year, month - 1, day);

// //     const validCalendarDate =
// //       parsed.getFullYear() === year &&
// //       parsed.getMonth() === month - 1 &&
// //       parsed.getDate() === day;

// //     if (!validCalendarDate) {
// //       return {
// //         valid: false,
// //         message: "Please enter a valid calendar date.",
// //       };
// //     }

// //     const today = new Date();
// //     today.setHours(0, 0, 0, 0);

// //     if (parsed < today) {
// //       return {
// //         valid: false,
// //         message: "Start date cannot be in the past.",
// //       };
// //     }

// //     return { valid: true, value };
// //   };

// //   // =====================================================
// //   // CREATE REQUEST - MATCHES BACKEND DTO
// //   // =====================================================

  
// // const sendRequest = async () => {
// //   if (requestLoading) return;

// //   try {
// //     // STEP 1: Basic validation

// //     if (!courseId) {
// //       Alert.alert("Validation Error", "Course is not selected.");
// //       return;
// //     }

// //     if (selectedTutors.length === 0) {
// //       Alert.alert("Validation Error", "Select at least one tutor.");
// //       return;
// //     }

// //     // STEP 2: Validate individual tutor schedules
// //     // (each tutor must carry exactly the number of
// //     // weekly slots required by the enrolled plan)

// //     const invalidTutor = selectedTutors.find(
// //       (tutor) =>
// //         !Number.isInteger(Number(tutor.tutor_id)) ||
// //         Number(tutor.tutor_id) <= 0 ||
// //         !Array.isArray(tutor.slots) ||
// //         tutor.slots.length !== requiredSlots ||
// //         tutor.slots.some(
// //           (slot) =>
// //             !String(slot?.day || "").trim() ||
// //             !String(slot?.time || "").trim()
// //         )
// //     );

// //     if (invalidTutor) {
// //       Alert.alert(
// //         "Invalid Schedule",
// //         `Exactly ${requiredSlots} slot(s) per week are required for ${invalidTutor.tutor_name || "a selected tutor"}.`
// //       );
// //       return;
// //     }

// //     // STEP 3: Learning mode

// //     if (
// //       learningMode !== "FullTime" &&
// //       learningMode !== "SpecificTime"
// //     ) {
// //       Alert.alert("Validation Error", "Invalid learning mode.");
// //       return;
// //     }

// //     // STEP 4: Learning duration

// //     let durationValue = null;
// //     let durationUnitValue = null;

// //     if (learningMode === "SpecificTime") {
// //       const parsedDuration = Number(
// //         String(learningDuration).trim()
// //       );

// //       if (
// //         !String(learningDuration).trim() ||
// //         !Number.isFinite(parsedDuration) ||
// //         parsedDuration <= 0
// //       ) {
// //         Alert.alert(
// //           "Invalid Duration",
// //           "Enter a duration greater than zero."
// //         );
// //         return;
// //       }

// //       durationValue = parsedDuration;
// //       durationUnitValue = learningDurationUnit;
// //     }

// //     // STEP 5: Individual tutor requests
// //     // Preserve selected order because backend creates tutor sequence
// //     // according to the order of tutor_requests.

// //     const tutorRequests = [];
// //     const uniqueTutorIds = new Set();

// //     for (const tutor of selectedTutors) {
// //       const tutorId = Number(tutor.tutor_id);

// //       if (!Number.isInteger(tutorId) || tutorId <= 0) {
// //         Alert.alert(
// //           "Validation Error",
// //           "Invalid tutor selected."
// //         );
// //         return;
// //       }

// //       if (uniqueTutorIds.has(tutorId)) {
// //         Alert.alert(
// //           "Duplicate Tutor",
// //           "A tutor cannot be selected more than once."
// //         );
// //         return;
// //       }

// //       uniqueTutorIds.add(tutorId);

// //       tutorRequests.push({
// //         tutor_id: tutorId,

// //         // Primary slot = first selected slot
// //         day: String(tutor.slots[0].day).trim(),
// //         time: String(tutor.slots[0].time).trim(),

// //         // ALL weekly slots selected for this tutor
// //         slots: tutor.slots.map((slot) => ({
// //           day: String(slot.day).trim(),
// //           time: String(slot.time).trim(),
// //         })),
// //       });
// //     }

// //     if (tutorRequests.length === 0) {
// //       Alert.alert(
// //         "Validation Error",
// //         "No valid tutor selected."
// //       );
// //       return;
// //     }

// //     // The backend obtains the saved plan from the enrollment.

// //     // STEP 9: EXACT REQUEST BODY
// //     // Matches the new CreateRequestDto.

// //     const requestBody = {
// //       course_id: Number(courseId),

// //       // Every tutor has an individual day and time
// //       tutor_requests: tutorRequests,

// //       learning_mode: learningMode,
// //       learning_duration: durationValue,
// //       learning_duration_unit: durationUnitValue,

// //     };

// //     console.log(
// //       "CREATE REQUEST BODY:",
// //       JSON.stringify(requestBody, null, 2)
// //     );

// //     // STEP 10: Authentication

// //     const token = await AsyncStorage.getItem("token");

// //     if (!token) {
// //       Alert.alert(
// //         "Authentication Error",
// //         "Your login session has expired. Please login again."
// //       );
// //       return;
// //     }

// //     // STEP 11: API CALL

// //     setRequestLoading(true);

// //     const response = await apiFetch(
// //       `${BASE_URL}/Student/create-request`,
// //       {
// //         method: "POST",
// //         headers: {
// //           Accept: "application/json",
// //           "Content-Type": "application/json",
// //           Authorization: `Bearer ${token}`,
// //         },
// //         body: JSON.stringify(requestBody),
// //       }
// //     );

// //     const responseText = await response.text();

// //     let data = {};

// //     try {
// //       data = responseText
// //         ? JSON.parse(responseText)
// //         : {};
// //     } catch {
// //       data = {
// //         message: responseText || "Unknown server response.",
// //       };
// //     }

// //     console.log("CREATE REQUEST STATUS:", response.status);

// //     console.log(
// //       "CREATE REQUEST RESPONSE:",
// //       JSON.stringify(data, null, 2)
// //     );

// //     // STEP 12: SUCCESS RESPONSE

// //     if (response.ok && data?.success === true) {
// //       let successMessage =
// //         data?.message || "Tutor request created successfully.";

// //       successMessage +=
// //         `\n\nRequest Group ID: ${data?.request_group_id ?? "N/A"}`;

// //       successMessage +=
// //         `\nRequest ID: ${data?.request_id ?? "N/A"}`;

// //       successMessage +=
// //         `\nCourse Plan ID: ${data?.plan_id ?? "N/A"}`;

// //       successMessage +=
// //         `\n\nTotal Tutors: ${data?.total_tutors ?? tutorRequests.length}`;

// //       successMessage +=
// //         `\nCurrent Tutor: #${data?.current_tutor_id ?? "N/A"}`;

// //       successMessage +=
// //         `\nTutor Sequence: ${data?.current_tutor_sequence ?? 1}`;

// //       successMessage +=
// //         `\nPlan Type: ${data?.plan_type ?? planType}`;

// //       successMessage +=
// //         `\n\nOriginal Duration: ${data?.original_duration_weeks ?? "N/A"} weeks`;

// //       successMessage +=
// //         `\nOriginal Classes/Week: ${data?.original_classes_per_week ?? "N/A"}`;

// //       successMessage +=
// //         `\nRequested Duration: ${data?.requested_duration_weeks ?? "N/A"} weeks`;

// //       successMessage +=
// //         `\nRequested Classes/Week: ${data?.requested_classes_per_week ?? "N/A"}`;

// //       successMessage +=
// //         `\nTotal Classes: ${data?.total_classes ?? "N/A"}`;

// //       successMessage +=
// //         `\nStart Date: ${data?.start_date ?? "N/A"}`;

// //       // Show each tutor's individual schedule

// //       const returnedTutorRequests = Array.isArray(data?.tutor_requests)
// //         ? data.tutor_requests
// //         : [];

// //       if (returnedTutorRequests.length > 0) {
// //         successMessage += "\n\nSelected Tutor Schedules:";

// //         returnedTutorRequests.forEach((tutor, index) => {
// //           successMessage +=
// //             `\n\n${index + 1}. Tutor #${tutor.tutor_id}` +
// //             `\nDay: ${tutor.day}` +
// //             `\nTime: ${tutor.time}` +
// //             `\nStatus: ${tutor.status}`;

// //           if (Array.isArray(tutor.slots)) {
// //             tutor.slots.forEach((slot, slotIndex) => {
// //               successMessage +=
// //                 `\nSlot ${slotIndex + 1}: ${slot.day} · ${slot.time}`;
// //             });
// //           }
// //         });
// //       }

// //       if (data?.response_deadline) {
// //         successMessage +=
// //           "\n\nThe first selected tutor has 2 minutes to accept your request.";
// //       }

// //       // Clear screen selection only after successful request.

// //       setRequestModal(false);
// //       clearSelectedTutors();
// //       resetRequestFields();

// //       Alert.alert(
// //         "Request Sent Successfully",
// //         successMessage,
// //         [
// //           {
// //             text: "OK",
// //             onPress: () => {
// //               // Keep user on this screen.
// //               // Refresh tutor availability.
// //               fetchTutors(sortBy);
// //             },
// //           },
// //         ]
// //       );

// //       return;
// //     }

// //     // STEP 13: BACKEND VALIDATION ERRORS

// //     const serverMessage =
// //       data?.message ||
// //       data?.error ||
// //       data?.title ||
// //       data?.detail ||
// //       `Server returned HTTP ${response.status}.`;

// //     let extraMessage = "";

// //     if (data?.request_group_id) {
// //       extraMessage +=
// //         `\n\nExisting Request Group ID: ${data.request_group_id}`;
// //     }

// //     if (
// //       Array.isArray(data?.missing_tutor_ids) &&
// //       data.missing_tutor_ids.length > 0
// //     ) {
// //       extraMessage +=
// //         `\n\nMissing Tutor IDs: ${data.missing_tutor_ids.join(", ")}`;
// //     }

// //     if (
// //       Array.isArray(data?.duplicate_tutor_ids) &&
// //       data.duplicate_tutor_ids.length > 0
// //     ) {
// //       extraMessage +=
// //         `\n\nDuplicate Tutor IDs: ${data.duplicate_tutor_ids.join(", ")}`;
// //     }

// //     if (data?.original_total_classes != null) {
// //       extraMessage +=
// //         `\n\nOriginal Total Classes: ${data.original_total_classes}`;
// //     }

// //     if (data?.requested_total_classes != null) {
// //       extraMessage +=
// //         `\nRequested Total Classes: ${data.requested_total_classes}`;
// //     }

// //     if (data?.error) {
// //       extraMessage += `\n\nDetails: ${data.error}`;
// //     }

// //     Alert.alert(
// //       `Request Failed (${response.status})`,
// //       serverMessage + extraMessage
// //     );
// //   } catch (error) {
// //     console.log("CREATE REQUEST ERROR:", error);

// //     Alert.alert(
// //       "Request Failed",
// //       error?.message || "Unable to connect to the server."
// //     );
// //   } finally {
// //     setRequestLoading(false);
// //   }
// // };


// //   // =====================================================
// //   // FLATTEN TUTOR RESPONSE
// //   // =====================================================

// //   const flattenedTutors = useMemo(() => {
// //     return tutorsData.flatMap((tutor) => {
// //       const slots = Array.isArray(tutor?.common_slots)
// //         ? tutor.common_slots
// //         : [];

// //       const information = {
// //         tutor_id: tutor?.tutor_id,
// //         tutor_name: tutor?.tutor_name,
// //         location: tutor?.location,
// //         distance: tutor?.distance,
// //         tutor_radius: tutor?.tutor_radius,
// //         institute: tutor?.institute,
// //         grade: tutor?.grade,
// //         hourly_rate: tutor?.hourly_rate,
// //         average_rating: tutor?.average_rating,
// //         total_reviews: tutor?.total_reviews,
// //         lab_completed: tutor?.lab_completed === true,
// //         previous_teachers: getPreviousTeachers(tutor),
// //         programming_languages: getProgrammingLanguages(tutor),
// //       };

// //       if (slots.length === 0) {
// //         return [{
// //           ...information,
// //           id: `tutor-${tutor?.tutor_id}`,
// //           day: "",
// //           time: "",
// //           is_available: false,
// //           availability_message: "No common schedule available.",
// //         }];
// //       }

// //       return slots.map((slot, index) => ({
// //         ...information,
// //         id: `${tutor?.tutor_id}-${slot?.day}-${slot?.time}-${index}`,
// //         day: slot?.day || "",
// //         time: slot?.time || "",
// //         is_available: slot?.is_available !== false,
// //         availability_message: slot?.availability_message || "",
// //         request_type: slot?.request_type || "",
// //         class_date: slot?.class_date || null,
// //       }));
// //     });
// //   }, [tutorsData]);

// //   // =====================================================
// //   // SEARCH FILTER
// //   // =====================================================

// //   const filteredTutors = useMemo(() => {
// //     const searchText = String(search || "")
// //       .trim()
// //       .toLowerCase();

// //     if (!searchText) return flattenedTutors;

// //     return flattenedTutors.filter((item) => {
// //       const basicMatch = [
// //         item?.tutor_name,
// //         item?.institute,
// //         item?.grade,
// //       ].some((value) =>
// //         String(value || "").toLowerCase().includes(searchText)
// //       );

// //       const teacherMatch = getPreviousTeachers(item).some(
// //         (teacher) =>
// //           [
// //             teacher?.teacher_name,
// //             teacher?.institute,
// //             teacher?.course_id,
// //             teacher?.study_year,
// //             teacher?.description,
// //           ].some((value) =>
// //             String(value || "").toLowerCase().includes(searchText)
// //           )
// //       );

// //       const languageMatch = getProgrammingLanguages(item).some(
// //         (language) =>
// //           String(language?.language_name || "")
// //             .toLowerCase()
// //             .includes(searchText)
// //       );

// //       return basicMatch || teacherMatch || languageMatch;
// //     });
// //   }, [flattenedTutors, search]);

// //   // =====================================================
// //   // RENDER PREVIOUS TEACHERS
// //   // =====================================================

// //   const renderPreviousTeachers = (item) => {
// //     const teachers = getPreviousTeachers(item);

// //     return (
// //       <View style={styles.extraSection}>
// //         <View style={styles.sectionHeading}>
// //           <Icon name="person-search" size={18} color={PRIMARY_COLOR} />
// //           <Text style={styles.sectionTitle}>
// //             Previously Studied Under
// //           </Text>
// //         </View>

// //         {teachers.length > 0 ? (
// //           teachers.map((teacher, index) => (
// //             <View
// //               key={`${teacher?.previous_teacher_id || index}-${index}`}
// //               style={styles.teacherItem}
// //             >
// //               <Icon name="school" size={17} color={PRIMARY_COLOR} />

// //               <View style={{ flex: 1, marginLeft: 9 }}>
// //                 <Text style={styles.teacherName}>
// //                   {teacher?.teacher_name || "Teacher unavailable"}
// //                 </Text>

// //                 {!!teacher?.institute && (
// //                   <Text style={styles.smallText}>
// //                     Institute: {teacher.institute}
// //                   </Text>
// //                 )}

// //                 {!!teacher?.course_id && (
// //                   <Text style={styles.smallText}>
// //                     Course ID: {teacher.course_id}
// //                   </Text>
// //                 )}

// //                 {!!teacher?.study_year && (
// //                   <Text style={styles.smallText}>
// //                     Study Year: {teacher.study_year}
// //                   </Text>
// //                 )}

// //                 {!!teacher?.description && (
// //                   <Text style={styles.smallText}>
// //                     {teacher.description}
// //                   </Text>
// //                 )}
// //               </View>
// //             </View>
// //           ))
// //         ) : (
// //           <Text style={styles.mutedText}>
// //             No previous teacher information provided.
// //           </Text>
// //         )}
// //       </View>
// //     );
// //   };

// //   // =====================================================
// //   // RENDER PROGRAMMING LANGUAGES
// //   // =====================================================

// //   const renderProgrammingLanguages = (item) => {
// //     const languages = getProgrammingLanguages(item);

// //     return (
// //       <View style={styles.extraSection}>
// //         <View style={styles.sectionHeading}>
// //           <Icon name="code" size={18} color={PRIMARY_COLOR} />
// //           <Text style={styles.sectionTitle}>
// //             Programming Languages
// //           </Text>
// //         </View>

// //         {languages.length > 0 ? (
// //           <View style={styles.chipContainer}>
// //             {languages.map((language, index) => (
// //               <View
// //                 key={`${language?.language_id || index}-${index}`}
// //                 style={styles.chip}
// //               >
// //                 <Text style={styles.chipText}>
// //                   {language?.language_name || "Unknown"}
// //                 </Text>
// //               </View>
// //             ))}
// //           </View>
// //         ) : (
// //           <Text style={styles.mutedText}>
// //             No programming languages provided.
// //           </Text>
// //         )}
// //       </View>
// //     );
// //   };

// //   // =====================================================
// //   // RENDER LAB STATUS
// //   // =====================================================

// //   const renderLabStatus = (item) => {
// //     const completed = item?.lab_completed === true;

// //     return (
// //       <View style={styles.extraSection}>
// //         <View style={styles.sectionHeading}>
// //           <Icon name="science" size={18} color={PRIMARY_COLOR} />
// //           <Text style={styles.sectionTitle}>Course Lab Status</Text>
// //         </View>

// //         <View
// //           style={[
// //             styles.labBadge,
// //             {
// //               backgroundColor: completed ? "#DCFCE7" : "#FEF3C7",
// //             },
// //           ]}
// //         >
// //           <Icon
// //             name={completed ? "check-circle" : "info-outline"}
// //             size={17}
// //             color={completed ? "#15803D" : "#B45309"}
// //           />

// //           <Text
// //             style={{
// //               marginLeft: 7,
// //               fontSize: 12,
// //               fontWeight: "700",
// //               color: completed ? "#15803D" : "#B45309",
// //             }}
// //           >
// //             {completed
// //               ? "Lab Attended / Completed"
// //               : "Lab Not Completed"}
// //           </Text>
// //         </View>
// //       </View>
// //     );
// //   };

// //   // =====================================================
// //   // RENDER SORT BUTTON
// //   // =====================================================

// //   const renderSortButton = (option) => {
// //     const active = sortBy === option.key;

// //     return (
// //       <TouchableOpacity
// //         key={option.key}
// //         style={[
// //           styles.sortButton,
// //           active && styles.sortButtonActive,
// //         ]}
// //         onPress={() => setSortBy(option.key)}
// //       >
// //         <Text
// //           style={[
// //             styles.sortButtonText,
// //             active && styles.sortButtonTextActive,
// //           ]}
// //         >
// //           {option.label}
// //         </Text>
// //       </TouchableOpacity>
// //     );
// //   };

// //   // =====================================================
// //   // RENDER TUTOR CARD
// //   // =====================================================

// //   const renderTutor = ({ item }) => {
// //     const unavailable = item?.is_available === false;
// //     const selected = isTutorSelected(item?.tutor_id);

// //     const tutorSelectedSlots = getTutorSelectedSlots(
// //       item?.tutor_id
// //     );

// //     const slotSelected = isSlotSelected(
// //       item?.tutor_id,
// //       item?.day,
// //       item?.time
// //     );

// //     return (
// //       <View
// //         style={[
// //           styles.card,
// //           selected && styles.cardSelected,
// //         ]}
// //       >
// //         <View style={styles.cardHeader}>
// //           <View style={styles.avatar}>
// //             <Text style={styles.avatarText}>
// //               {item?.tutor_name
// //                 ? item.tutor_name.charAt(0).toUpperCase()
// //                 : "T"}
// //             </Text>
// //           </View>

// //           <View style={{ flex: 1, marginLeft: 12 }}>
// //             <Text style={styles.tutorName}>
// //               {item?.tutor_name || "Tutor"}
// //             </Text>

// //             <View style={styles.ratingRow}>
// //               <Icon name="star" size={16} color="#F59E0B" />
// //               <Text style={styles.ratingText}>
// //                 {getRating(item).toFixed(1)}
// //               </Text>
// //               <Text style={styles.mutedText}>
// //                 ({getReviewCount(item)} reviews)
// //               </Text>
// //             </View>
// //           </View>

// //           <Icon
// //             name={slotSelected ? "check-circle" : "radio-button-unchecked"}
// //             size={25}
// //             color={slotSelected ? PRIMARY_COLOR : "#CBD5E1"}
// //           />
// //         </View>

// //         <View style={styles.infoRow}>
// //           <Icon name="school" size={16} color="#64748B" />
// //           <Text style={styles.infoText}>
// //             {getInstitute(item)}
// //           </Text>
// //         </View>

// //         <View style={styles.infoRow}>
// //           <Icon name="grade" size={16} color="#64748B" />
// //           <Text style={styles.infoText}>
// //             Grade: {getGrade(item)}
// //           </Text>
// //         </View>

// //         <View style={styles.infoRow}>
// //           <Icon name="payments" size={16} color={PRIMARY_COLOR} />
// //           <Text style={styles.feeText}>
// //             Rs. {getHourlyRate(item)} / hour
// //           </Text>
// //         </View>

// //         <View style={styles.infoRow}>
// //           <Icon name="place" size={16} color="#64748B" />
// //           <Text style={styles.infoText}>
// //             {item?.location || "Location unavailable"}
// //           </Text>
// //         </View>

// //         <View style={styles.infoRow}>
// //           <Icon name="near-me" size={16} color="#64748B" />
// //           <Text style={styles.infoText}>
// //             {getDistance(item).toFixed(2)} km away
// //           </Text>
// //         </View>

// //         {renderLabStatus(item)}
// //         {renderPreviousTeachers(item)}
// //         {renderProgrammingLanguages(item)}

// //         {selected && (
// //           <View style={styles.planProgressRow}>
// //             <Icon
// //               name="event-available"
// //               size={16}
// //               color={PRIMARY_COLOR}
// //             />

// //             <Text style={styles.planProgressText}>
// //               Selected slots: {tutorSelectedSlots.length} /{" "}
// //               {requiredSlots} per week
// //             </Text>
// //           </View>
// //         )}

// //         <View
// //           style={[
// //             styles.slotCard,
// //             {
// //               backgroundColor: unavailable ? "#FFFBEB" : "#F0FDF4",
// //               borderColor: unavailable ? "#FDE68A" : "#BBF7D0",
// //             },
// //             slotSelected && styles.slotCardSelected,
// //           ]}
// //         >
// //           <View style={styles.infoRow}>
// //             <Icon
// //               name={unavailable ? "cancel" : "check-circle"}
// //               size={18}
// //               color={unavailable ? "#B45309" : "#15803D"}
// //             />

// //             <Text
// //               style={{
// //                 fontSize: 13,
// //                 fontWeight: "700",
// //                 color: unavailable ? "#B45309" : "#15803D",
// //               }}
// //             >
// //               {unavailable ? "Slot Unavailable" : "Available Slot"}
// //             </Text>
// //           </View>

// //           <View style={styles.infoRow}>
// //             <Icon name="event" size={16} color="#475569" />
// //             <Text style={styles.infoText}>
// //               {item?.day || "Day unavailable"}
// //             </Text>
// //           </View>

// //           <View style={styles.infoRow}>
// //             <Icon name="schedule" size={16} color="#475569" />
// //             <Text style={styles.infoText}>
// //               {item?.time || "Time unavailable"}
// //             </Text>
// //           </View>

// //           {unavailable && (
// //             <Text style={styles.warningText}>
// //               {item?.availability_message ||
// //                 "Tutor unavailable for this slot."}
// //             </Text>
// //           )}
// //         </View>

// //         <TouchableOpacity
// //           style={[
// //             styles.mainButton,
// //             slotSelected && { backgroundColor: "#15803D" },
// //             unavailable && { opacity: 0.5 },
// //           ]}
// //           disabled={unavailable}
// //           onPress={() => toggleTutorSelection(item)}
// //         >
// //           <Icon
// //             name={slotSelected ? "check-circle" : "add-circle-outline"}
// //             size={19}
// //             color="#FFFFFF"
// //           />

// //           <Text style={styles.mainButtonText}>
// //             {slotSelected
// //               ? "Slot Selected (tap to remove)"
// //               : selected
// //               ? `Add Slot (${tutorSelectedSlots.length}/${requiredSlots})`
// //               : "Select Slot"}
// //           </Text>
// //         </TouchableOpacity>
// //       </View>
// //     );
// //   };

// //   // =====================================================
// //   // MAIN UI
// //   // =====================================================

// //   return (
// //     <SafeAreaView style={styles.container}>
// //       <StatusBar
// //         barStyle="dark-content"
// //         backgroundColor="#F8FAFC"
// //       />

// //       {/* HEADER */}

// //       <View style={styles.topBar}>
// //         <TouchableOpacity
// //           style={styles.backButton}
// //           onPress={() => navigation.goBack()}
// //         >
// //           <Icon name="arrow-back" size={22} color="#0F172A" />
// //         </TouchableOpacity>

// //         <View style={{ flex: 1, alignItems: "center" }}>
// //           <Text style={styles.headerSubtitle}>
// //             TUTOR DISCOVERY
// //           </Text>

// //           <Text style={styles.headerTitle} numberOfLines={1}>
// //             {courseName || "Available Tutors"}
// //           </Text>
// //         </View>

// //         <View style={{ width: 40 }} />
// //       </View>

// //       {/* SEARCH */}

// //       <View style={styles.searchContainer}>
// //         <Icon name="search" size={20} color="#94A3B8" />

// //         <TextInput
// //           placeholder="Search tutor, teacher, institute..."
// //           placeholderTextColor="#94A3B8"
// //           value={search}
// //           onChangeText={setSearch}
// //           style={styles.searchInput}
// //         />

// //         {search.length > 0 && (
// //           <TouchableOpacity onPress={() => setSearch("")}>
// //             <Icon name="close" size={19} color="#94A3B8" />
// //           </TouchableOpacity>
// //         )}
// //       </View>

// //       {/* SORT */}

// //       <View style={styles.sortSection}>
// //         <Text style={styles.sortLabel}>Sort by:</Text>

// //         <View style={styles.sortRow}>
// //           {SORT_OPTIONS.map(renderSortButton)}
// //         </View>
// //       </View>

// //       {/* PLAN REQUIREMENT BANNER */}

// //       <View style={styles.planBanner}>
// //         <Icon name="info-outline" size={18} color={PRIMARY_COLOR} />

// //         <View style={{ flex: 1, marginLeft: 8 }}>
// //           <Text style={styles.planBannerTitle}>
// //             {planTypeState === "Accelerated"
// //               ? "Fast Track Plan"
// //               : "Normal Plan"}{" "}
// //             · select {requiredSlots} slot
// //             {requiredSlots > 1 ? "s" : ""} per tutor
// //           </Text>

// //           <Text style={styles.planBannerText}>
// //             Only tutors with at least {requiredSlots} common free weekly
// //             slot{requiredSlots > 1 ? "s" : ""} are shown. Tap{" "}
// //             {requiredSlots} common slot{requiredSlots > 1 ? "s" : ""} on a
// //             tutor card to build the weekly schedule, then send the request.
// //           </Text>
// //         </View>
// //       </View>

// //       {/* SELECTED TUTORS */}

// //       {selectedTutors.length > 0 && (
// //         <View style={styles.selectionBar}>
// //           <View style={{ flex: 1 }}>
// //             <Text style={styles.selectionTitle}>
// //               {selectedTutors.length} Tutor(s) Selected
// //             </Text>

// //             <Text style={styles.mutedText}>
// //               {requiredSlots} slot(s) per week per tutor
// //             </Text>
// //           </View>

// //           <TouchableOpacity
// //             style={styles.clearButton}
// //             onPress={clearSelectedTutors}
// //           >
// //             <Icon name="delete-outline" size={19} color="#64748B" />
// //           </TouchableOpacity>

// //           <TouchableOpacity
// //             style={styles.continueButton}
// //             onPress={openRequestModal}
// //           >
// //             <Text style={styles.continueText}>Continue</Text>
// //             <Icon name="arrow-forward" size={17} color="#FFFFFF" />
// //           </TouchableOpacity>
// //         </View>
// //       )}


// //       {/* TUTOR LIST */}

// //       {loading ? (
// //         <View style={styles.centerContainer}>
// //           <ActivityIndicator
// //             size="large"
// //             color={PRIMARY_COLOR}
// //           />
// //           <Text style={styles.mutedText}>
// //             Finding tutors nearby...
// //           </Text>
// //         </View>
// //       ) : (
// //         <FlatList
// //           data={filteredTutors}
// //           keyExtractor={(item) => String(item.id)}
// //           renderItem={renderTutor}
// //           extraData={selectedTutors}
// //           showsVerticalScrollIndicator={false}
// //           keyboardShouldPersistTaps="handled"
// //           contentContainerStyle={styles.listContent}
// //           ListEmptyComponent={
// //             <View style={styles.emptyContainer}>
// //               <Icon name="search-off" size={42} color="#94A3B8" />
// //               <Text style={styles.emptyTitle}>
// //                 No Tutors Available
// //               </Text>
// //               <Text style={styles.mutedText}>
// //                 Try changing your search or sort option.
// //               </Text>
// //             </View>
// //           }
// //         />
// //       )}

// //       {/* ================================================= */}
// //       {/* REQUEST MODAL */}
// //       {/* ================================================= */}

// //       <Modal
// //         visible={requestModal}
// //         transparent
// //         animationType="slide"
// //         onRequestClose={closeRequestModal}
// //       >
// //         <View style={styles.modalOverlay}>
// //           <View style={styles.modalCard}>
// //             <View style={styles.modalHeader}>
// //               <View>
// //                 <Text style={styles.modalTitle}>
// //                   Class Request
// //                 </Text>
// //                 <Text style={styles.mutedText}>
// //                   {selectedTutors.length} tutor(s) selected
// //                 </Text>
// //               </View>

// //               <TouchableOpacity
// //                 onPress={closeRequestModal}
// //                 disabled={requestLoading}
// //               >
// //                 <Icon name="close" size={23} color="#64748B" />
// //               </TouchableOpacity>
// //             </View>

// //             <ScrollView
// //               contentContainerStyle={styles.modalBody}
// //               showsVerticalScrollIndicator={false}
// //               keyboardShouldPersistTaps="handled"
// //             >
              
// //             {/* SELECTED TUTORS */}

// //             <Text style={styles.fieldLabel}>
// //               Selected Tutors & Individual Schedules
// //             </Text>

// //             {selectedTutors.map((tutor, index) => (
// //               <View
// //                 key={`${tutor.tutor_id}-${index}`}
// //                 style={styles.selectedTutorRow}
// //               >
// //                 <View style={{ flex: 1 }}>
// //                   <Text style={styles.teacherName}>
// //                     {index + 1}. {tutor.tutor_name}
// //                   </Text>

// //                   <Text style={styles.mutedText}>
// //                     {tutor.institute || "Institute unavailable"}
// //                   </Text>

// //                   <View style={{ marginTop: 6 }}>
// //                     {(tutor.slots || []).map((slot, slotIndex) => (
// //                       <Text
// //                         key={`${slot.day}-${slot.time}-${slotIndex}`}
// //                         style={styles.infoText}
// //                       >
// //                         Slot {slotIndex + 1}: {slot.day} · {slot.time}
// //                       </Text>
// //                     ))}
// //                   </View>
// //                 </View>

// //                 <TouchableOpacity
// //                   disabled={requestLoading}
// //                   onPress={() => removeTutorCompletely(tutor.tutor_id)}
// //                 >
// //                   <Icon name="close" size={20} color="#64748B" />
// //                 </TouchableOpacity>
// //               </View>
// //             ))}

// //             {/* INDIVIDUAL SCHEDULE NOTICE */}

// //             <View style={styles.summaryCard}>
// //               <Text style={styles.fieldLabel}>
// //                 Request Queue
// //               </Text>

// //               <Text style={styles.infoText}>
// //                 Total selected tutors: {selectedTutors.length}
// //               </Text>

// //               <Text style={styles.infoText}>
// //                 First tutor: {selectedTutors[0]?.tutor_name || "N/A"}
// //               </Text>

// //               <Text style={styles.infoText}>
// //                 Each tutor receives their own selected day and time.
// //               </Text>
// //             </View>

// //             <View style={styles.notice}>
// //               <Icon
// //                 name="info-outline"
// //                 size={19}
// //                 color={PRIMARY_COLOR}
// //               />

// //               <Text style={styles.noticeText}>
// //                 The first selected tutor receives your request first.
// //                 If they reject or do not accept within 2 minutes,
// //                 the request moves to the next selected tutor.
// //                 Each tutor keeps their own selected schedule.
// //               </Text>
// //             </View>


// //               {/* SLOT */}

// //               <View style={styles.summaryCard}>
// //                 <Text style={styles.fieldLabel}>
// //                   Weekly Schedule ({requiredSlots} slot
// //                   {requiredSlots > 1 ? "s" : ""} per week per tutor)
// //                 </Text>

// //                 {selectedTutors.map((tutor, tutorIndex) => (
// //                   <View
// //                     key={`${tutor.tutor_id}-${tutorIndex}`}
// //                     style={{ marginTop: 6 }}
// //                   >
// //                     <Text style={styles.infoText}>
// //                       {tutorIndex + 1}. {tutor.tutor_name}
// //                     </Text>

// //                     {(tutor.slots || []).map((slot, slotIndex) => (
// //                       <Text
// //                         key={`${slot.day}-${slot.time}-${slotIndex}`}
// //                         style={styles.mutedText}
// //                       >
// //                         {"   "}Slot {slotIndex + 1}: {slot.day} ·{" "}
// //                         {slot.time}
// //                       </Text>
// //                     ))}
// //                   </View>
// //                 ))}
// //               </View>

// //               <View style={styles.notice}>
// //                 <Icon name="info-outline" size={19} color={PRIMARY_COLOR} />

// //                 <Text style={styles.noticeText}>
// //                   The first selected tutor receives your request first.
// //                   If they do not accept within 2 minutes, the request
// //                   moves to the next selected tutor.
// //                 </Text>
// //               </View>

// //               {/* LEARNING MODE */}

// //               {/* <Text style={styles.fieldLabel}>
// //                 Learning Mode
// //               </Text>

// //               <View style={styles.segmentedControl}>
// //                 {["FullTime", "SpecificTime"].map((mode) => (
// //                   <TouchableOpacity
// //                     key={mode}
// //                     disabled={requestLoading}
// //                     style={[
// //                       styles.segmentButton,
// //                       learningMode === mode &&
// //                         styles.segmentButtonActive,
// //                     ]}
// //                     onPress={() => setLearningMode(mode)}
// //                   >
// //                     <Text
// //                       style={[
// //                         styles.segmentText,
// //                         learningMode === mode &&
// //                           styles.segmentTextActive,
// //                       ]}
// //                     >
// //                       {mode === "FullTime"
// //                         ? "Full Time"
// //                         : "Specific Time"}
// //                     </Text>
// //                   </TouchableOpacity>
// //                 ))}
// //               </View>

// //               {learningMode === "SpecificTime" && (
// //                 <View style={styles.durationSection}>
// //                   <Text style={styles.fieldLabel}>
// //                     Learning Duration
// //                   </Text>

// //                   <TextInput
// //                     style={styles.textInput}
// //                     placeholder="Enter duration e.g. 4"
// //                     placeholderTextColor="#94A3B8"
// //                     keyboardType="numeric"
// //                     value={learningDuration}
// //                     onChangeText={setLearningDuration}
// //                     editable={!requestLoading}
// //                   />

// //                   <Text style={styles.fieldLabel}>
// //                     Duration Unit
// //                   </Text>

// //                   <View style={styles.chipContainer}>
// //                     {DURATION_UNITS.map((unit) => (
// //                       <TouchableOpacity
// //                         key={unit}
// //                         disabled={requestLoading}
// //                         style={[
// //                           styles.chip,
// //                           learningDurationUnit === unit &&
// //                             styles.chipActive,
// //                         ]}
// //                         onPress={() =>
// //                           setLearningDurationUnit(unit)
// //                         }
// //                       >
// //                         <Text
// //                           style={[
// //                             styles.chipText,
// //                             learningDurationUnit === unit &&
// //                               styles.chipTextActive,
// //                           ]}
// //                         >
// //                           {unit}
// //                         </Text>
// //                       </TouchableOpacity>
// //                     ))}
// //                   </View>
// //                 </View>
// //               )} */}

// //               <Text style={styles.fieldLabel}>Enrolled course plan</Text>
// //               <Text style={styles.helperText}>
// //                 {planType === "Accelerated" ? "Fast track" : "Normal"}: {params.planWeeks} weeks · {params.planClassesPerWeek} class(es) per week · 16 classes total.
// //                 The saved plan will be used for this request. Matching weekly availability is required.
// //               </Text>

// //               {/* SUBMIT */}

// //               <TouchableOpacity
// //                 style={[
// //                   styles.submitButton,
// //                   requestLoading && { opacity: 0.6 },
// //                 ]}
// //                 disabled={requestLoading}
// //                 onPress={sendRequest}
// //               >
// //                 {requestLoading ? (
// //                   <ActivityIndicator color="#FFFFFF" />
// //                 ) : (
// //                   <>
// //                     <Icon
// //                       name="send"
// //                       size={18}
// //                       color="#FFFFFF"
// //                     />
// //                     <Text style={styles.submitButtonText}>
// //                       Send Request to {selectedTutors.length} Tutor(s)
// //                     </Text>
// //                   </>
// //                 )}
// //               </TouchableOpacity>

// //               <TouchableOpacity
// //                 style={styles.cancelButton}
// //                 disabled={requestLoading}
// //                 onPress={closeRequestModal}
// //               >
// //                 <Text style={styles.cancelButtonText}>
// //                   Cancel
// //                 </Text>
// //               </TouchableOpacity>
// //             </ScrollView>
// //           </View>
// //         </View>
// //       </Modal>
// //     </SafeAreaView>
// //   );
// // };

// // // =====================================================
// // // STYLES
// // // =====================================================

// // const styles = StyleSheet.create({
// //   container: {
// //     flex: 1,
// //     backgroundColor: "#F8FAFC",
// //   },

// //   topBar: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     justifyContent: "space-between",
// //     paddingHorizontal: 16,
// //     paddingVertical: 12,
// //     backgroundColor: "#FFFFFF",
// //     borderBottomWidth: 1,
// //     borderBottomColor: "#F1F5F9",
// //   },

// //   backButton: {
// //     width: 40,
// //     height: 40,
// //     borderRadius: 20,
// //     backgroundColor: "#F1F5F9",
// //     alignItems: "center",
// //     justifyContent: "center",
// //   },

// //   headerSubtitle: {
// //     fontSize: 11,
// //     color: "#64748B",
// //     fontWeight: "600",
// //   },

// //   headerTitle: {
// //     fontSize: 16,
// //     color: "#0F172A",
// //     fontWeight: "700",
// //     marginTop: 3,
// //   },

// //   searchContainer: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     backgroundColor: "#FFFFFF",
// //     borderRadius: 12,
// //     marginHorizontal: 16,
// //     marginTop: 12,
// //     marginBottom: 8,
// //     paddingHorizontal: 14,
// //     height: 46,
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //   },

// //   searchInput: {
// //     flex: 1,
// //     marginLeft: 10,
// //     fontSize: 14,
// //     color: "#0F172A",
// //   },

// //   sortSection: {
// //     paddingHorizontal: 13,
// //     paddingBottom: 12,
// //   },

// //   sortLabel: {
// //     fontSize: 13,
// //     fontWeight: "700",
// //     color: "#334155",
// //     marginBottom: 8,
// //   },

// //   sortRow: {
// //     flexDirection: "row",
// //     justifyContent: "space-between",
// //   },

// //   sortButton: {
// //     flex: 1,
// //     marginHorizontal: 3,
// //     height: 37,
// //     borderRadius: 20,
// //     borderWidth: 1,
// //     borderColor: "#CBD5E1",
// //     backgroundColor: "#F1F5F9",
// //     alignItems: "center",
// //     justifyContent: "center",
// //   },

// //   sortButtonActive: {
// //     backgroundColor: PRIMARY_COLOR,
// //     borderColor: PRIMARY_COLOR,
// //   },

// //   sortButtonText: {
// //     color: "#475569",
// //     fontSize: 11,
// //     fontWeight: "600",
// //   },

// //   sortButtonTextActive: {
// //     color: "#FFFFFF",
// //   },

// //   selectionBar: {
// //     marginHorizontal: 16,
// //     marginBottom: 10,
// //     padding: 10,
// //     backgroundColor: "#FFFFFF",
// //     borderWidth: 1,
// //     borderColor: "#D1FAE5",
// //     borderRadius: 12,
// //     flexDirection: "row",
// //     alignItems: "center",
// //   },

// //   selectionTitle: {
// //     color: "#0F172A",
// //     fontWeight: "700",
// //     fontSize: 13,
// //   },

// //   clearButton: {
// //     width: 36,
// //     height: 36,
// //     backgroundColor: "#F1F5F9",
// //     borderRadius: 18,
// //     alignItems: "center",
// //     justifyContent: "center",
// //     marginHorizontal: 5,
// //   },

// //   continueButton: {
// //     flexDirection: "row",
// //     backgroundColor: PRIMARY_COLOR,
// //     height: 36,
// //     paddingHorizontal: 11,
// //     borderRadius: 9,
// //     alignItems: "center",
// //     justifyContent: "center",
// //   },

// //   continueText: {
// //     color: "#FFFFFF",
// //     fontSize: 12,
// //     fontWeight: "700",
// //     marginRight: 5,
// //   },

// //   centerContainer: {
// //     flex: 1,
// //     justifyContent: "center",
// //     alignItems: "center",
// //     gap: 12,
// //   },

// //   listContent: {
// //     paddingHorizontal: 16,
// //     paddingBottom: 40,
// //   },

// //   card: {
// //     backgroundColor: "#FFFFFF",
// //     borderRadius: 16,
// //     padding: 15,
// //     marginBottom: 15,
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //     elevation: 2,
// //   },

// //   cardSelected: {
// //     borderColor: PRIMARY_COLOR,
// //     borderWidth: 2,
// //   },

// //   cardHeader: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //   },

// //   avatar: {
// //     width: 44,
// //     height: 44,
// //     borderRadius: 22,
// //     backgroundColor: "#E0F2FE",
// //     alignItems: "center",
// //     justifyContent: "center",
// //   },

// //   avatarText: {
// //     fontSize: 18,
// //     fontWeight: "700",
// //     color: PRIMARY_COLOR,
// //   },

// //   tutorName: {
// //     fontSize: 16,
// //     fontWeight: "700",
// //     color: "#0F172A",
// //   },

// //   ratingRow: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     marginTop: 3,
// //     gap: 4,
// //   },

// //   ratingText: {
// //     fontSize: 13,
// //     fontWeight: "700",
// //     color: "#0F172A",
// //   },

// //   infoRow: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     marginTop: 9,
// //   },

// //   infoText: {
// //     fontSize: 12,
// //     color: "#475569",
// //     marginLeft: 7,
// //     flex: 1,
// //   },

// //   feeText: {
// //     color: PRIMARY_COLOR,
// //     fontSize: 13,
// //     fontWeight: "700",
// //     marginLeft: 7,
// //   },

// //   extraSection: {
// //     marginTop: 12,
// //     padding: 11,
// //     backgroundColor: "#F8FAFC",
// //     borderRadius: 11,
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //   },

// //   sectionHeading: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     marginBottom: 8,
// //   },

// //   sectionTitle: {
// //     fontSize: 13,
// //     fontWeight: "700",
// //     color: "#334155",
// //     marginLeft: 7,
// //   },

// //   teacherItem: {
// //     flexDirection: "row",
// //     alignItems: "flex-start",
// //     borderTopWidth: 1,
// //     borderTopColor: "#E2E8F0",
// //     paddingVertical: 8,
// //   },

// //   teacherName: {
// //     fontSize: 13,
// //     color: "#0F172A",
// //     fontWeight: "700",
// //   },

// //   smallText: {
// //     fontSize: 11,
// //     color: "#64748B",
// //     marginTop: 3,
// //   },

// //   mutedText: {
// //     fontSize: 11,
// //     color: "#64748B",
// //     marginTop: 3,
// //   },

// //   chipContainer: {
// //     flexDirection: "row",
// //     flexWrap: "wrap",
// //     gap: 7,
// //   },

// //   chip: {
// //     backgroundColor: "#E0F2FE",
// //     paddingHorizontal: 10,
// //     paddingVertical: 7,
// //     borderRadius: 8,
// //     alignItems: "center",
// //     justifyContent: "center",
// //     borderWidth: 1,
// //     borderColor: "#BAE6FD",
// //   },

// //   chipActive: {
// //     backgroundColor: "#E8F5F2",
// //     borderColor: PRIMARY_COLOR,
// //   },

// //   chipText: {
// //     color: "#075985",
// //     fontSize: 12,
// //     fontWeight: "600",
// //   },

// //   chipTextActive: {
// //     color: PRIMARY_COLOR,
// //   },

// //   labBadge: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     padding: 9,
// //     borderRadius: 8,
// //   },

// //   slotCard: {
// //     marginTop: 12,
// //     padding: 12,
// //     borderWidth: 1,
// //     borderRadius: 11,
// //   },

// //   slotCardSelected: {
// //     borderWidth: 2,
// //     borderColor: PRIMARY_COLOR,
// //     backgroundColor: "#ECFDF5",
// //   },

// //   planProgressRow: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     marginTop: 10,
// //   },

// //   planProgressText: {
// //     marginLeft: 7,
// //     fontSize: 12,
// //     fontWeight: "700",
// //     color: PRIMARY_COLOR,
// //   },

// //   planBanner: {
// //     flexDirection: "row",
// //     alignItems: "flex-start",
// //     backgroundColor: "#ECFDF5",
// //     borderWidth: 1,
// //     borderColor: "#A7F3D0",
// //     borderRadius: 12,
// //     padding: 12,
// //     marginHorizontal: 16,
// //     marginTop: 8,
// //   },

// //   planBannerTitle: {
// //     fontSize: 13,
// //     fontWeight: "800",
// //     color: "#065F46",
// //   },

// //   planBannerText: {
// //     fontSize: 11.5,
// //     color: "#047857",
// //     marginTop: 3,
// //     lineHeight: 16,
// //   },

// //   warningText: {
// //     color: "#B45309",
// //     fontSize: 11,
// //     marginTop: 8,
// //   },

// //   mainButton: {
// //     backgroundColor: PRIMARY_COLOR,
// //     height: 44,
// //     borderRadius: 10,
// //     flexDirection: "row",
// //     justifyContent: "center",
// //     alignItems: "center",
// //     marginTop: 13,
// //   },

// //   mainButtonText: {
// //     color: "#FFFFFF",
// //     fontWeight: "700",
// //     fontSize: 13,
// //     marginLeft: 7,
// //   },

// //   emptyContainer: {
// //     alignItems: "center",
// //     paddingVertical: 50,
// //   },

// //   emptyTitle: {
// //     fontSize: 16,
// //     fontWeight: "700",
// //     color: "#0F172A",
// //     marginTop: 12,
// //   },

// //   modalOverlay: {
// //     flex: 1,
// //     backgroundColor: "rgba(15,23,42,0.55)",
// //     justifyContent: "center",
// //     padding: 16,
// //   },

// //   modalCard: {
// //     backgroundColor: "#FFFFFF",
// //     borderRadius: 18,
// //     maxHeight: "92%",
// //     overflow: "hidden",
// //   },

// //   modalHeader: {
// //     flexDirection: "row",
// //     justifyContent: "space-between",
// //     alignItems: "center",
// //     padding: 17,
// //     borderBottomWidth: 1,
// //     borderBottomColor: "#E2E8F0",
// //   },

// //   modalTitle: {
// //     fontSize: 18,
// //     fontWeight: "700",
// //     color: "#0F172A",
// //   },

// //   modalBody: {
// //     padding: 17,
// //     paddingBottom: 25,
// //   },

// //   selectedTutorRow: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     padding: 11,
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //     borderRadius: 9,
// //     backgroundColor: "#F8FAFC",
// //     marginBottom: 7,
// //   },

// //   summaryCard: {
// //     padding: 12,
// //     borderRadius: 10,
// //     backgroundColor: "#F8FAFC",
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //     marginVertical: 12,
// //   },

// //   fieldLabel: {
// //     fontSize: 13,
// //     color: "#334155",
// //     fontWeight: "700",
// //     marginTop: 12,
// //     marginBottom: 8,
// //   },

// //   notice: {
// //     flexDirection: "row",
// //     alignItems: "flex-start",
// //     padding: 11,
// //     borderRadius: 9,
// //     backgroundColor: "#F0FDFA",
// //     borderWidth: 1,
// //     borderColor: "#CCFBF1",
// //     marginVertical: 12,
// //   },

// //   noticeText: {
// //     flex: 1,
// //     marginLeft: 8,
// //     fontSize: 12,
// //     lineHeight: 18,
// //     color: "#115E59",
// //   },

// //   successNotice: {
// //     flexDirection: "row",
// //     alignItems: "flex-start",
// //     backgroundColor: "#DCFCE7",
// //     padding: 11,
// //     borderRadius: 9,
// //     marginBottom: 12,
// //   },

// //   successNoticeText: {
// //     flex: 1,
// //     marginLeft: 8,
// //     fontSize: 12,
// //     color: "#166534",
// //     lineHeight: 17,
// //   },

// //   helperText: {
// //     fontSize: 11,
// //     color: "#64748B",
// //     lineHeight: 17,
// //     marginBottom: 10,
// //   },

// //   segmentedControl: {
// //     flexDirection: "row",
// //     backgroundColor: "#F1F5F9",
// //     borderRadius: 10,
// //     padding: 3,
// //     marginVertical: 9,
// //   },

// //   segmentButton: {
// //     flex: 1,
// //     paddingVertical: 11,
// //     alignItems: "center",
// //     borderRadius: 8,
// //   },

// //   segmentButtonActive: {
// //     backgroundColor: "#FFFFFF",
// //     elevation: 2,
// //   },

// //   segmentText: {
// //     color: "#64748B",
// //     fontSize: 13,
// //     fontWeight: "600",
// //   },

// //   segmentTextActive: {
// //     color: PRIMARY_COLOR,
// //     fontWeight: "700",
// //   },

// //   durationSection: {
// //     marginTop: 5,
// //     marginBottom: 12,
// //   },

// //   textInput: {
// //     height: 45,
// //     borderWidth: 1,
// //     borderColor: "#CBD5E1",
// //     borderRadius: 9,
// //     paddingHorizontal: 12,
// //     fontSize: 14,
// //     color: "#0F172A",
// //     marginBottom: 10,
// //     backgroundColor: "#FFFFFF",
// //   },

// //   submitButton: {
// //     backgroundColor: PRIMARY_COLOR,
// //     minHeight: 47,
// //     borderRadius: 10,
// //     flexDirection: "row",
// //     alignItems: "center",
// //     justifyContent: "center",
// //     marginTop: 16,
// //     gap: 8,
// //   },

// //   submitButtonText: {
// //     color: "#FFFFFF",
// //     fontWeight: "700",
// //     fontSize: 13,
// //   },

// //   cancelButton: {
// //     height: 43,
// //     justifyContent: "center",
// //     alignItems: "center",
// //     marginTop: 5,
// //   },

// //   cancelButtonText: {
// //     fontSize: 14,
// //     fontWeight: "600",
// //     color: "#64748B",
// //   },
// // });

// // export default StudentFindTutor;

















































// // // import React, { useEffect, useMemo, useState } from "react";
// // // import {
// // //   View,
// // //   Text,
// // //   StyleSheet,
// // //   SafeAreaView,
// // //   TextInput,
// // //   FlatList,
// // //   TouchableOpacity,
// // //   ActivityIndicator,
// // //   Alert,
// // //   Modal,
// // //   ScrollView,
// // //   StatusBar,
// // //   Platform,
// // // } from "react-native";

// // // import Icon from "react-native-vector-icons/MaterialIcons";
// // // import AsyncStorage from "@react-native-async-storage/async-storage";

// // // import colors from "../utils/colors";
// // // import { BASE_URL } from "../../config/api";

// // // const PRIMARY_COLOR = colors?.primary || "#1E8E7E";

// // // const DURATION_UNITS = ["Days", "Weeks", "Months"];

// // // const SORT_OPTIONS = [
// // //   { key: "institute", label: "Institute" },
// // //   { key: "feedback", label: "Feedback" },
// // //   { key: "grade", label: "Grade" },
// // //   { key: "fee", label: "Fee" },
// // // ];

// // // const StudentFindTutor = ({ navigation, route }) => {
// // //   const params = route?.params || {};

// // //   const {
// // //     courseId,
// // //     courseName,
// // //     userLat,
// // //     userLng,
// // //   } = params;

// // //   // Admin's original course settings, if supplied by previous screen.
// // //   const standardDurationWeeks = Number(
// // //     params.standardDurationWeeks ??
// // //     params.standard_duration_weeks ??
// // //     0
// // //   );

// // //   const standardClassesPerWeek = Number(
// // //     params.standardClassesPerWeek ??
// // //     params.standard_classes_per_week ??
// // //     0
// // //   );

// // //   const hasStandardPlan =
// // //     Number.isInteger(standardDurationWeeks) &&
// // //     standardDurationWeeks > 0 &&
// // //     Number.isInteger(standardClassesPerWeek) &&
// // //     standardClassesPerWeek > 0;

// // //   const originalTotalClasses = hasStandardPlan
// // //     ? standardDurationWeeks * standardClassesPerWeek
// // //     : null;

// // //   // =====================================================
// // //   // STATES
// // //   // =====================================================

// // //   const [tutorsData, setTutorsData] = useState([]);
// // //   const [loading, setLoading] = useState(true);
// // //   const [search, setSearch] = useState("");
// // //   const [sortBy, setSortBy] = useState("feedback");

// // //   const [selectedTutors, setSelectedTutors] = useState([]);
// // //   const [selectedRequestDay, setSelectedRequestDay] = useState("");
// // //   const [selectedRequestTime, setSelectedRequestTime] = useState("");

// // //   const [requestModal, setRequestModal] = useState(false);
// // //   const [requestLoading, setRequestLoading] = useState(false);

// // //   const [learningMode, setLearningMode] = useState("FullTime");
// // //   const [learningDuration, setLearningDuration] = useState("");
// // //   const [learningDurationUnit, setLearningDurationUnit] =
// // //     useState("Weeks");

// // //   const planType = params.planType;

// // //   // Number of weekly slots each tutor must be selected
// // //   // for (1 / 2 / 4 according to the enrolled course
// // //   // plan). Initialized from the previous screen and
// // //   // refreshed from the search API response.
// // //   const [requiredSlots, setRequiredSlots] = useState(
// // //     Number(params.planClassesPerWeek) > 0
// // //       ? Number(params.planClassesPerWeek)
// // //       : 1
// // //   );

// // //   const [planTypeState, setPlanTypeState] = useState(
// // //     params.planType || "Normal"
// // //   );

// // //   // =====================================================
// // //   // FETCH VISITING TUTORS
// // //   // =====================================================

// // //   useEffect(() => {
// // //     fetchTutors(sortBy);
// // //     // eslint-disable-next-line react-hooks/exhaustive-deps
// // //   }, [sortBy, courseId, userLat, userLng]);

// // //   const fetchTutors = async (selectedSort = "feedback") => {
// // //     try {
// // //       setLoading(true);

// // //       if (!courseId || userLat == null || userLng == null) {
// // //         setTutorsData([]);
// // //         Alert.alert(
// // //           "Missing Information",
// // //           "Course or student location is missing."
// // //         );
// // //         return;
// // //       }

// // //       const latitude = Number(userLat);
// // //       const longitude = Number(userLng);

// // //       if (
// // //         !Number.isFinite(latitude) ||
// // //         !Number.isFinite(longitude) ||
// // //         latitude < -90 ||
// // //         latitude > 90 ||
// // //         longitude < -180 ||
// // //         longitude > 180
// // //       ) {
// // //         setTutorsData([]);
// // //         Alert.alert(
// // //           "Invalid Location",
// // //           "Please provide a valid student location."
// // //         );
// // //         return;
// // //       }

// // //       const token = await AsyncStorage.getItem("token");

// // //       if (!token) {
// // //         setTutorsData([]);
// // //         Alert.alert(
// // //           "Authentication Error",
// // //           "Your session has expired. Please login again."
// // //         );
// // //         return;
// // //       }

// // //       const url =
// // //         `${BASE_URL}/Student/search-by-time-location-visiting-tutor` +
// // //         `?userLat=${encodeURIComponent(latitude)}` +
// // //         `&userLng=${encodeURIComponent(longitude)}` +
// // //         `&courseId=${encodeURIComponent(courseId)}` +
// // //         `&sortBy=${encodeURIComponent(selectedSort)}`;

// // //       console.log("SEARCH VISITING TUTORS:", url);

// // //       const response = await fetch(url, {
// // //         method: "GET",
// // //         headers: {
// // //           Accept: "application/json",
// // //           Authorization: `Bearer ${token}`,
// // //         },
// // //       });

// // //       const responseText = await response.text();

// // //       let data = {};

// // //       try {
// // //         data = responseText ? JSON.parse(responseText) : {};
// // //       } catch {
// // //         data = { message: responseText };
// // //       }

// // //       console.log("SEARCH STATUS:", response.status);
// // //       console.log("SEARCH RESPONSE:", data);

// // //       if (!response.ok) {
// // //         setTutorsData([]);
// // //         Alert.alert(
// // //           "Search Failed",
// // //           data?.message || "Unable to find available tutors."
// // //         );
// // //         return;
// // //       }

// // //       setTutorsData(
// // //         Array.isArray(data?.tutors) ? data.tutors : []
// // //       );

// // //       // Plan requirement returned by the backend
// // //       // (authoritative source of truth).

// // //       if (Number(data?.required_slots_per_week) > 0) {
// // //         setRequiredSlots(
// // //           Number(data.required_slots_per_week)
// // //         );
// // //       }

// // //       if (data?.plan_type) {
// // //         setPlanTypeState(data.plan_type);
// // //       }
// // //     } catch (error) {
// // //       console.log("FETCH TUTORS ERROR:", error);
// // //       setTutorsData([]);

// // //       Alert.alert(
// // //         "Connection Error",
// // //         "Unable to connect to the server. Please try again."
// // //       );
// // //     } finally {
// // //       setLoading(false);
// // //     }
// // //   };

// // //   // =====================================================
// // //   // HELPERS
// // //   // =====================================================

// // //   const getInstitute = (item) =>
// // //     item?.institute || "Institute unavailable";

// // //   const getGrade = (item) => item?.grade || "N/A";

// // //   const getHourlyRate = (item) => {
// // //     const value = Number(item?.hourly_rate ?? 0);
// // //     return Number.isFinite(value) ? value : 0;
// // //   };

// // //   const getRating = (item) => {
// // //     const value = Number(item?.average_rating ?? 0);
// // //     return Number.isFinite(value) ? value : 0;
// // //   };

// // //   const getReviewCount = (item) => {
// // //     const value = Number(item?.total_reviews ?? 0);
// // //     return Number.isFinite(value) ? value : 0;
// // //   };

// // //   const getDistance = (item) => {
// // //     const value = Number(item?.distance ?? 0);
// // //     return Number.isFinite(value) ? value : 0;
// // //   };

// // //   const getPreviousTeachers = (item) =>
// // //     Array.isArray(item?.previous_teachers)
// // //       ? item.previous_teachers
// // //       : [];

// // //   const getProgrammingLanguages = (item) =>
// // //     Array.isArray(item?.programming_languages)
// // //       ? item.programming_languages
// // //       : [];

// // //   const isTutorSelected = (tutorId) =>
// // //     selectedTutors.some(
// // //       (tutor) => Number(tutor.tutor_id) === Number(tutorId)
// // //     );

// // //   const getTutorSelectedSlots = (tutorId) => {
// // //     const tutor = selectedTutors.find(
// // //       (tutor) => Number(tutor.tutor_id) === Number(tutorId)
// // //     );

// // //     return tutor?.slots || [];
// // //   };

// // //   const isSlotSelected = (tutorId, day, time) =>
// // //     getTutorSelectedSlots(tutorId).some(
// // //       (slot) =>
// // //         String(slot.day || "").trim() ===
// // //           String(day || "").trim() &&
// // //         String(slot.time || "").trim() ===
// // //           String(time || "").trim()
// // //     );

// // //   const clearSelectedTutors = () => {
// // //     setSelectedTutors([]);
// // //     setSelectedRequestDay("");
// // //     setSelectedRequestTime("");
// // //     setRequestModal(false);
// // //   };

// // //   // Removes a tutor and ALL their selected slots
// // //   // (used by the request modal's remove button).
// // //   const removeTutorCompletely = (tutorId) => {
// // //     const remaining = selectedTutors.filter(
// // //       (tutor) => Number(tutor.tutor_id) !== Number(tutorId)
// // //     );

// // //     setSelectedTutors(remaining);

// // //     setSelectedRequestDay(remaining[0]?.slots?.[0]?.day || "");
// // //     setSelectedRequestTime(remaining[0]?.slots?.[0]?.time || "");
// // //   };


// // //   const resetRequestFields = () => {
// // //     setLearningMode("FullTime");
// // //     setLearningDuration("");
// // //     setLearningDurationUnit("Weeks");
// // //   };

// // //   // =====================================================
// // //   // SELECT / UNSELECT TUTOR
// // //   // =====================================================

  
// // // const toggleTutorSelection = (item) => {
// // //   const tutorId = Number(item?.tutor_id);

// // //   if (!Number.isInteger(tutorId) || tutorId <= 0) {
// // //     Alert.alert("Error", "Invalid tutor selected.");
// // //     return;
// // //   }

// // //   const itemDay = String(item?.day || "").trim();
// // //   const itemTime = String(item?.time || "").trim();

// // //   if (!itemDay || !itemTime) {
// // //     Alert.alert(
// // //       "Invalid Schedule",
// // //       "Tutor day or time is missing."
// // //     );
// // //     return;
// // //   }

// // //   if (item?.is_available === false) {
// // //     Alert.alert(
// // //       "Tutor Unavailable",
// // //       item?.availability_message ||
// // //         "This tutor is unavailable for this slot."
// // //     );
// // //     return;
// // //   }

// // //   const alreadySelected = isTutorSelected(tutorId);

// // //   // =========================================
// // //   // CASE 1: SLOT ALREADY SELECTED -> REMOVE IT
// // //   // =========================================

// // //   if (alreadySelected && isSlotSelected(tutorId, itemDay, itemTime)) {
// // //     const remaining = selectedTutors
// // //       .map((tutor) =>
// // //         Number(tutor.tutor_id) === tutorId
// // //           ? {
// // //               ...tutor,
// // //               slots: tutor.slots.filter(
// // //                 (slot) =>
// // //                   String(slot.day || "").trim() !== itemDay ||
// // //                   String(slot.time || "").trim() !== itemTime
// // //               ),
// // //             }
// // //           : tutor
// // //       )
// // //       .filter((tutor) => (tutor.slots || []).length > 0);

// // //     setSelectedTutors(remaining);

// // //     // Keep first tutor schedule for compatibility
// // //     setSelectedRequestDay(remaining[0]?.slots?.[0]?.day || "");
// // //     setSelectedRequestTime(remaining[0]?.slots?.[0]?.time || "");

// // //     if (remaining.length === 0) {
// // //       setRequestModal(false);
// // //     }

// // //     return;
// // //   }

// // //   // ==================================================
// // //   // CASE 2: TUTOR SELECTED, NEW SLOT -> RESPECT PLAN LIMIT
// // //   // ==================================================

// // //   if (alreadySelected) {
// // //     const currentSlots = getTutorSelectedSlots(tutorId);

// // //     if (currentSlots.length >= requiredSlots) {
// // //       Alert.alert(
// // //         "Plan Limit Reached",
// // //         `Your plan allows exactly ${requiredSlots} slot(s) per week for this tutor. Remove a selected slot first to choose a different one.`
// // //       );
// // //       return;
// // //     }

// // //     setSelectedTutors((previous) =>
// // //       previous.map((tutor) =>
// // //         Number(tutor.tutor_id) === tutorId
// // //           ? {
// // //               ...tutor,
// // //               slots: [
// // //                 ...tutor.slots,
// // //                 { day: itemDay, time: itemTime },
// // //               ],
// // //             }
// // //           : tutor
// // //       )
// // //     );

// // //     return;
// // //   }

// // //   // ==================================================
// // //   // CASE 3: TUTOR NOT SELECTED YET -> SELECT WITH THIS SLOT
// // //   // ==================================================

// // //   const selectedTutor = {
// // //     tutor_id: tutorId,
// // //     tutor_name: item?.tutor_name || "Tutor",
// // //     location: item?.location || "",
// // //     distance: item?.distance ?? 0,
// // //     tutor_radius: item?.tutor_radius ?? 0,
// // //     institute: item?.institute || "",
// // //     grade: item?.grade || "",
// // //     hourly_rate: item?.hourly_rate ?? 0,
// // //     average_rating: item?.average_rating ?? 0,
// // //     total_reviews: item?.total_reviews ?? 0,
// // //     lab_completed: item?.lab_completed === true,
// // //     previous_teachers: getPreviousTeachers(item),
// // //     programming_languages: getProgrammingLanguages(item),

// // //     // ALL weekly slots selected for this tutor.
// // //     // More slots are added by tapping other slot cards.
// // //     slots: [{ day: itemDay, time: itemTime }],

// // //     is_available: item?.is_available !== false,
// // //   };

// // //   setSelectedTutors((previous) => {
// // //     const updated = [...previous, selectedTutor];

// // //     // Keep first tutor schedule for compatibility
// // //     setSelectedRequestDay(updated[0]?.slots?.[0]?.day || "");
// // //     setSelectedRequestTime(updated[0]?.slots?.[0]?.time || "");

// // //     return updated;
// // //   });
// // // };


// // //   // =====================================================
// // //   // REQUEST MODAL
// // //   // =====================================================

  
// // // const openRequestModal = () => {
// // //   if (selectedTutors.length === 0) {
// // //     Alert.alert(
// // //       "Select Tutor",
// // //       "Please select at least one tutor."
// // //     );
// // //     return;
// // //   }

// // //   const invalidTutor = selectedTutors.find(
// // //     (tutor) =>
// // //       !tutor.tutor_id ||
// // //       !Array.isArray(tutor.slots) ||
// // //       tutor.slots.length !== requiredSlots ||
// // //       tutor.slots.some(
// // //         (slot) =>
// // //           !String(slot?.day || "").trim() ||
// // //           !String(slot?.time || "").trim()
// // //       )
// // //   );

// // //   if (invalidTutor) {
// // //     Alert.alert(
// // //       "Missing Slots",
// // //       `Your plan requires exactly ${requiredSlots} slot(s) per week for ${invalidTutor.tutor_name || "each tutor"}. Currently selected: ${(invalidTutor.slots || []).length}.`
// // //     );
// // //     return;
// // //   }

// // //   resetRequestFields();
// // //   setRequestModal(true);
// // // };


// // //   const closeRequestModal = () => {
// // //     if (requestLoading) return;

// // //     setRequestModal(false);
// // //     resetRequestFields();
// // //   };

// // //   // =====================================================
// // //   // DATE VALIDATION
// // //   // =====================================================

// // //   const validateStartDate = (dateString) => {
// // //     const value = String(dateString || "").trim();

// // //     const match = value.match(
// // //       /^(\d{4})-(\d{2})-(\d{2})$/
// // //     );

// // //     if (!match) {
// // //       return {
// // //         valid: false,
// // //         message: "Enter date in YYYY-MM-DD format.",
// // //       };
// // //     }

// // //     const year = Number(match[1]);
// // //     const month = Number(match[2]);
// // //     const day = Number(match[3]);

// // //     const parsed = new Date(year, month - 1, day);

// // //     const validCalendarDate =
// // //       parsed.getFullYear() === year &&
// // //       parsed.getMonth() === month - 1 &&
// // //       parsed.getDate() === day;

// // //     if (!validCalendarDate) {
// // //       return {
// // //         valid: false,
// // //         message: "Please enter a valid calendar date.",
// // //       };
// // //     }

// // //     const today = new Date();
// // //     today.setHours(0, 0, 0, 0);

// // //     if (parsed < today) {
// // //       return {
// // //         valid: false,
// // //         message: "Start date cannot be in the past.",
// // //       };
// // //     }

// // //     return { valid: true, value };
// // //   };

// // //   // =====================================================
// // //   // CREATE REQUEST - MATCHES BACKEND DTO
// // //   // =====================================================

  
// // // const sendRequest = async () => {
// // //   if (requestLoading) return;

// // //   try {
// // //     // STEP 1: Basic validation

// // //     if (!courseId) {
// // //       Alert.alert("Validation Error", "Course is not selected.");
// // //       return;
// // //     }

// // //     if (selectedTutors.length === 0) {
// // //       Alert.alert("Validation Error", "Select at least one tutor.");
// // //       return;
// // //     }

// // //     // STEP 2: Validate individual tutor schedules
// // //     // (each tutor must carry exactly the number of
// // //     // weekly slots required by the enrolled plan)

// // //     const invalidTutor = selectedTutors.find(
// // //       (tutor) =>
// // //         !Number.isInteger(Number(tutor.tutor_id)) ||
// // //         Number(tutor.tutor_id) <= 0 ||
// // //         !Array.isArray(tutor.slots) ||
// // //         tutor.slots.length !== requiredSlots ||
// // //         tutor.slots.some(
// // //           (slot) =>
// // //             !String(slot?.day || "").trim() ||
// // //             !String(slot?.time || "").trim()
// // //         )
// // //     );

// // //     if (invalidTutor) {
// // //       Alert.alert(
// // //         "Invalid Schedule",
// // //         `Exactly ${requiredSlots} slot(s) per week are required for ${invalidTutor.tutor_name || "a selected tutor"}.`
// // //       );
// // //       return;
// // //     }

// // //     // STEP 3: Learning mode

// // //     if (
// // //       learningMode !== "FullTime" &&
// // //       learningMode !== "SpecificTime"
// // //     ) {
// // //       Alert.alert("Validation Error", "Invalid learning mode.");
// // //       return;
// // //     }

// // //     // STEP 4: Learning duration

// // //     let durationValue = null;
// // //     let durationUnitValue = null;

// // //     if (learningMode === "SpecificTime") {
// // //       const parsedDuration = Number(
// // //         String(learningDuration).trim()
// // //       );

// // //       if (
// // //         !String(learningDuration).trim() ||
// // //         !Number.isFinite(parsedDuration) ||
// // //         parsedDuration <= 0
// // //       ) {
// // //         Alert.alert(
// // //           "Invalid Duration",
// // //           "Enter a duration greater than zero."
// // //         );
// // //         return;
// // //       }

// // //       durationValue = parsedDuration;
// // //       durationUnitValue = learningDurationUnit;
// // //     }

// // //     // STEP 5: Individual tutor requests
// // //     // Preserve selected order because backend creates tutor sequence
// // //     // according to the order of tutor_requests.

// // //     const tutorRequests = [];
// // //     const uniqueTutorIds = new Set();

// // //     for (const tutor of selectedTutors) {
// // //       const tutorId = Number(tutor.tutor_id);

// // //       if (!Number.isInteger(tutorId) || tutorId <= 0) {
// // //         Alert.alert(
// // //           "Validation Error",
// // //           "Invalid tutor selected."
// // //         );
// // //         return;
// // //       }

// // //       if (uniqueTutorIds.has(tutorId)) {
// // //         Alert.alert(
// // //           "Duplicate Tutor",
// // //           "A tutor cannot be selected more than once."
// // //         );
// // //         return;
// // //       }

// // //       uniqueTutorIds.add(tutorId);

// // //       tutorRequests.push({
// // //         tutor_id: tutorId,

// // //         // Primary slot = first selected slot
// // //         day: String(tutor.slots[0].day).trim(),
// // //         time: String(tutor.slots[0].time).trim(),

// // //         // ALL weekly slots selected for this tutor
// // //         slots: tutor.slots.map((slot) => ({
// // //           day: String(slot.day).trim(),
// // //           time: String(slot.time).trim(),
// // //         })),
// // //       });
// // //     }

// // //     if (tutorRequests.length === 0) {
// // //       Alert.alert(
// // //         "Validation Error",
// // //         "No valid tutor selected."
// // //       );
// // //       return;
// // //     }

// // //     // The backend obtains the saved plan from the enrollment.

// // //     // STEP 9: EXACT REQUEST BODY
// // //     // Matches the new CreateRequestDto.

// // //     const requestBody = {
// // //       course_id: Number(courseId),

// // //       // Every tutor has an individual day and time
// // //       tutor_requests: tutorRequests,

// // //       learning_mode: learningMode,
// // //       learning_duration: durationValue,
// // //       learning_duration_unit: durationUnitValue,

// // //     };

// // //     console.log(
// // //       "CREATE REQUEST BODY:",
// // //       JSON.stringify(requestBody, null, 2)
// // //     );

// // //     // STEP 10: Authentication

// // //     const token = await AsyncStorage.getItem("token");

// // //     if (!token) {
// // //       Alert.alert(
// // //         "Authentication Error",
// // //         "Your login session has expired. Please login again."
// // //       );
// // //       return;
// // //     }

// // //     // STEP 11: API CALL

// // //     setRequestLoading(true);

// // //     const response = await fetch(
// // //       `${BASE_URL}/Student/create-request`,
// // //       {
// // //         method: "POST",
// // //         headers: {
// // //           Accept: "application/json",
// // //           "Content-Type": "application/json",
// // //           Authorization: `Bearer ${token}`,
// // //         },
// // //         body: JSON.stringify(requestBody),
// // //       }
// // //     );

// // //     const responseText = await response.text();

// // //     let data = {};

// // //     try {
// // //       data = responseText
// // //         ? JSON.parse(responseText)
// // //         : {};
// // //     } catch {
// // //       data = {
// // //         message: responseText || "Unknown server response.",
// // //       };
// // //     }

// // //     console.log("CREATE REQUEST STATUS:", response.status);

// // //     console.log(
// // //       "CREATE REQUEST RESPONSE:",
// // //       JSON.stringify(data, null, 2)
// // //     );

// // //     // STEP 12: SUCCESS RESPONSE

// // //     if (response.ok && data?.success === true) {
// // //       let successMessage =
// // //         data?.message || "Tutor request created successfully.";

// // //       successMessage +=
// // //         `\n\nRequest Group ID: ${data?.request_group_id ?? "N/A"}`;

// // //       successMessage +=
// // //         `\nRequest ID: ${data?.request_id ?? "N/A"}`;

// // //       successMessage +=
// // //         `\nCourse Plan ID: ${data?.plan_id ?? "N/A"}`;

// // //       successMessage +=
// // //         `\n\nTotal Tutors: ${data?.total_tutors ?? tutorRequests.length}`;

// // //       successMessage +=
// // //         `\nCurrent Tutor: #${data?.current_tutor_id ?? "N/A"}`;

// // //       successMessage +=
// // //         `\nTutor Sequence: ${data?.current_tutor_sequence ?? 1}`;

// // //       successMessage +=
// // //         `\nPlan Type: ${data?.plan_type ?? planType}`;

// // //       successMessage +=
// // //         `\n\nOriginal Duration: ${data?.original_duration_weeks ?? "N/A"} weeks`;

// // //       successMessage +=
// // //         `\nOriginal Classes/Week: ${data?.original_classes_per_week ?? "N/A"}`;

// // //       successMessage +=
// // //         `\nRequested Duration: ${data?.requested_duration_weeks ?? "N/A"} weeks`;

// // //       successMessage +=
// // //         `\nRequested Classes/Week: ${data?.requested_classes_per_week ?? "N/A"}`;

// // //       successMessage +=
// // //         `\nTotal Classes: ${data?.total_classes ?? "N/A"}`;

// // //       successMessage +=
// // //         `\nStart Date: ${data?.start_date ?? "N/A"}`;

// // //       // Show each tutor's individual schedule

// // //       const returnedTutorRequests = Array.isArray(data?.tutor_requests)
// // //         ? data.tutor_requests
// // //         : [];

// // //       if (returnedTutorRequests.length > 0) {
// // //         successMessage += "\n\nSelected Tutor Schedules:";

// // //         returnedTutorRequests.forEach((tutor, index) => {
// // //           successMessage +=
// // //             `\n\n${index + 1}. Tutor #${tutor.tutor_id}` +
// // //             `\nDay: ${tutor.day}` +
// // //             `\nTime: ${tutor.time}` +
// // //             `\nStatus: ${tutor.status}`;

// // //           if (Array.isArray(tutor.slots)) {
// // //             tutor.slots.forEach((slot, slotIndex) => {
// // //               successMessage +=
// // //                 `\nSlot ${slotIndex + 1}: ${slot.day} · ${slot.time}`;
// // //             });
// // //           }
// // //         });
// // //       }

// // //       if (data?.response_deadline) {
// // //         successMessage +=
// // //           "\n\nThe first selected tutor has 2 minutes to accept your request.";
// // //       }

// // //       // Clear screen selection only after successful request.

// // //       setRequestModal(false);
// // //       clearSelectedTutors();
// // //       resetRequestFields();

// // //       Alert.alert(
// // //         "Request Sent Successfully",
// // //         successMessage,
// // //         [
// // //           {
// // //             text: "OK",
// // //             onPress: () => {
// // //               // Keep user on this screen.
// // //               // Refresh tutor availability.
// // //               fetchTutors(sortBy);
// // //             },
// // //           },
// // //         ]
// // //       );

// // //       return;
// // //     }

// // //     // STEP 13: BACKEND VALIDATION ERRORS

// // //     const serverMessage =
// // //       data?.message ||
// // //       data?.error ||
// // //       data?.title ||
// // //       data?.detail ||
// // //       `Server returned HTTP ${response.status}.`;

// // //     let extraMessage = "";

// // //     if (data?.request_group_id) {
// // //       extraMessage +=
// // //         `\n\nExisting Request Group ID: ${data.request_group_id}`;
// // //     }

// // //     if (
// // //       Array.isArray(data?.missing_tutor_ids) &&
// // //       data.missing_tutor_ids.length > 0
// // //     ) {
// // //       extraMessage +=
// // //         `\n\nMissing Tutor IDs: ${data.missing_tutor_ids.join(", ")}`;
// // //     }

// // //     if (
// // //       Array.isArray(data?.duplicate_tutor_ids) &&
// // //       data.duplicate_tutor_ids.length > 0
// // //     ) {
// // //       extraMessage +=
// // //         `\n\nDuplicate Tutor IDs: ${data.duplicate_tutor_ids.join(", ")}`;
// // //     }

// // //     if (data?.original_total_classes != null) {
// // //       extraMessage +=
// // //         `\n\nOriginal Total Classes: ${data.original_total_classes}`;
// // //     }

// // //     if (data?.requested_total_classes != null) {
// // //       extraMessage +=
// // //         `\nRequested Total Classes: ${data.requested_total_classes}`;
// // //     }

// // //     if (data?.error) {
// // //       extraMessage += `\n\nDetails: ${data.error}`;
// // //     }

// // //     Alert.alert(
// // //       `Request Failed (${response.status})`,
// // //       serverMessage + extraMessage
// // //     );
// // //   } catch (error) {
// // //     console.log("CREATE REQUEST ERROR:", error);

// // //     Alert.alert(
// // //       "Request Failed",
// // //       error?.message || "Unable to connect to the server."
// // //     );
// // //   } finally {
// // //     setRequestLoading(false);
// // //   }
// // // };


// // //   // =====================================================
// // //   // FLATTEN TUTOR RESPONSE
// // //   // =====================================================

// // //   const flattenedTutors = useMemo(() => {
// // //     return tutorsData.flatMap((tutor) => {
// // //       const slots = Array.isArray(tutor?.common_slots)
// // //         ? tutor.common_slots
// // //         : [];

// // //       const information = {
// // //         tutor_id: tutor?.tutor_id,
// // //         tutor_name: tutor?.tutor_name,
// // //         location: tutor?.location,
// // //         distance: tutor?.distance,
// // //         tutor_radius: tutor?.tutor_radius,
// // //         institute: tutor?.institute,
// // //         grade: tutor?.grade,
// // //         hourly_rate: tutor?.hourly_rate,
// // //         average_rating: tutor?.average_rating,
// // //         total_reviews: tutor?.total_reviews,
// // //         lab_completed: tutor?.lab_completed === true,
// // //         previous_teachers: getPreviousTeachers(tutor),
// // //         programming_languages: getProgrammingLanguages(tutor),
// // //       };

// // //       if (slots.length === 0) {
// // //         return [{
// // //           ...information,
// // //           id: `tutor-${tutor?.tutor_id}`,
// // //           day: "",
// // //           time: "",
// // //           is_available: false,
// // //           availability_message: "No common schedule available.",
// // //         }];
// // //       }

// // //       return slots.map((slot, index) => ({
// // //         ...information,
// // //         id: `${tutor?.tutor_id}-${slot?.day}-${slot?.time}-${index}`,
// // //         day: slot?.day || "",
// // //         time: slot?.time || "",
// // //         is_available: slot?.is_available !== false,
// // //         availability_message: slot?.availability_message || "",
// // //         request_type: slot?.request_type || "",
// // //         class_date: slot?.class_date || null,
// // //       }));
// // //     });
// // //   }, [tutorsData]);

// // //   // =====================================================
// // //   // SEARCH FILTER
// // //   // =====================================================

// // //   const filteredTutors = useMemo(() => {
// // //     const searchText = String(search || "")
// // //       .trim()
// // //       .toLowerCase();

// // //     if (!searchText) return flattenedTutors;

// // //     return flattenedTutors.filter((item) => {
// // //       const basicMatch = [
// // //         item?.tutor_name,
// // //         item?.institute,
// // //         item?.grade,
// // //       ].some((value) =>
// // //         String(value || "").toLowerCase().includes(searchText)
// // //       );

// // //       const teacherMatch = getPreviousTeachers(item).some(
// // //         (teacher) =>
// // //           [
// // //             teacher?.teacher_name,
// // //             teacher?.institute,
// // //             teacher?.course_id,
// // //             teacher?.study_year,
// // //             teacher?.description,
// // //           ].some((value) =>
// // //             String(value || "").toLowerCase().includes(searchText)
// // //           )
// // //       );

// // //       const languageMatch = getProgrammingLanguages(item).some(
// // //         (language) =>
// // //           String(language?.language_name || "")
// // //             .toLowerCase()
// // //             .includes(searchText)
// // //       );

// // //       return basicMatch || teacherMatch || languageMatch;
// // //     });
// // //   }, [flattenedTutors, search]);

// // //   // =====================================================
// // //   // RENDER PREVIOUS TEACHERS
// // //   // =====================================================

// // //   const renderPreviousTeachers = (item) => {
// // //     const teachers = getPreviousTeachers(item);

// // //     return (
// // //       <View style={styles.extraSection}>
// // //         <View style={styles.sectionHeading}>
// // //           <Icon name="person-search" size={18} color={PRIMARY_COLOR} />
// // //           <Text style={styles.sectionTitle}>
// // //             Previously Studied Under
// // //           </Text>
// // //         </View>

// // //         {teachers.length > 0 ? (
// // //           teachers.map((teacher, index) => (
// // //             <View
// // //               key={`${teacher?.previous_teacher_id || index}-${index}`}
// // //               style={styles.teacherItem}
// // //             >
// // //               <Icon name="school" size={17} color={PRIMARY_COLOR} />

// // //               <View style={{ flex: 1, marginLeft: 9 }}>
// // //                 <Text style={styles.teacherName}>
// // //                   {teacher?.teacher_name || "Teacher unavailable"}
// // //                 </Text>

// // //                 {!!teacher?.institute && (
// // //                   <Text style={styles.smallText}>
// // //                     Institute: {teacher.institute}
// // //                   </Text>
// // //                 )}

// // //                 {!!teacher?.course_id && (
// // //                   <Text style={styles.smallText}>
// // //                     Course ID: {teacher.course_id}
// // //                   </Text>
// // //                 )}

// // //                 {!!teacher?.study_year && (
// // //                   <Text style={styles.smallText}>
// // //                     Study Year: {teacher.study_year}
// // //                   </Text>
// // //                 )}

// // //                 {!!teacher?.description && (
// // //                   <Text style={styles.smallText}>
// // //                     {teacher.description}
// // //                   </Text>
// // //                 )}
// // //               </View>
// // //             </View>
// // //           ))
// // //         ) : (
// // //           <Text style={styles.mutedText}>
// // //             No previous teacher information provided.
// // //           </Text>
// // //         )}
// // //       </View>
// // //     );
// // //   };

// // //   // =====================================================
// // //   // RENDER PROGRAMMING LANGUAGES
// // //   // =====================================================

// // //   const renderProgrammingLanguages = (item) => {
// // //     const languages = getProgrammingLanguages(item);

// // //     return (
// // //       <View style={styles.extraSection}>
// // //         <View style={styles.sectionHeading}>
// // //           <Icon name="code" size={18} color={PRIMARY_COLOR} />
// // //           <Text style={styles.sectionTitle}>
// // //             Programming Languages
// // //           </Text>
// // //         </View>

// // //         {languages.length > 0 ? (
// // //           <View style={styles.chipContainer}>
// // //             {languages.map((language, index) => (
// // //               <View
// // //                 key={`${language?.language_id || index}-${index}`}
// // //                 style={styles.chip}
// // //               >
// // //                 <Text style={styles.chipText}>
// // //                   {language?.language_name || "Unknown"}
// // //                 </Text>
// // //               </View>
// // //             ))}
// // //           </View>
// // //         ) : (
// // //           <Text style={styles.mutedText}>
// // //             No programming languages provided.
// // //           </Text>
// // //         )}
// // //       </View>
// // //     );
// // //   };

// // //   // =====================================================
// // //   // RENDER LAB STATUS
// // //   // =====================================================

// // //   const renderLabStatus = (item) => {
// // //     const completed = item?.lab_completed === true;

// // //     return (
// // //       <View style={styles.extraSection}>
// // //         <View style={styles.sectionHeading}>
// // //           <Icon name="science" size={18} color={PRIMARY_COLOR} />
// // //           <Text style={styles.sectionTitle}>Course Lab Status</Text>
// // //         </View>

// // //         <View
// // //           style={[
// // //             styles.labBadge,
// // //             {
// // //               backgroundColor: completed ? "#DCFCE7" : "#FEF3C7",
// // //             },
// // //           ]}
// // //         >
// // //           <Icon
// // //             name={completed ? "check-circle" : "info-outline"}
// // //             size={17}
// // //             color={completed ? "#15803D" : "#B45309"}
// // //           />

// // //           <Text
// // //             style={{
// // //               marginLeft: 7,
// // //               fontSize: 12,
// // //               fontWeight: "700",
// // //               color: completed ? "#15803D" : "#B45309",
// // //             }}
// // //           >
// // //             {completed
// // //               ? "Lab Attended / Completed"
// // //               : "Lab Not Completed"}
// // //           </Text>
// // //         </View>
// // //       </View>
// // //     );
// // //   };

// // //   // =====================================================
// // //   // RENDER SORT BUTTON
// // //   // =====================================================

// // //   const renderSortButton = (option) => {
// // //     const active = sortBy === option.key;

// // //     return (
// // //       <TouchableOpacity
// // //         key={option.key}
// // //         style={[
// // //           styles.sortButton,
// // //           active && styles.sortButtonActive,
// // //         ]}
// // //         onPress={() => setSortBy(option.key)}
// // //       >
// // //         <Text
// // //           style={[
// // //             styles.sortButtonText,
// // //             active && styles.sortButtonTextActive,
// // //           ]}
// // //         >
// // //           {option.label}
// // //         </Text>
// // //       </TouchableOpacity>
// // //     );
// // //   };

// // //   // =====================================================
// // //   // RENDER TUTOR CARD
// // //   // =====================================================

// // //   const renderTutor = ({ item }) => {
// // //     const unavailable = item?.is_available === false;
// // //     const selected = isTutorSelected(item?.tutor_id);

// // //     const tutorSelectedSlots = getTutorSelectedSlots(
// // //       item?.tutor_id
// // //     );

// // //     const slotSelected = isSlotSelected(
// // //       item?.tutor_id,
// // //       item?.day,
// // //       item?.time
// // //     );

// // //     return (
// // //       <View
// // //         style={[
// // //           styles.card,
// // //           selected && styles.cardSelected,
// // //         ]}
// // //       >
// // //         <View style={styles.cardHeader}>
// // //           <View style={styles.avatar}>
// // //             <Text style={styles.avatarText}>
// // //               {item?.tutor_name
// // //                 ? item.tutor_name.charAt(0).toUpperCase()
// // //                 : "T"}
// // //             </Text>
// // //           </View>

// // //           <View style={{ flex: 1, marginLeft: 12 }}>
// // //             <Text style={styles.tutorName}>
// // //               {item?.tutor_name || "Tutor"}
// // //             </Text>

// // //             <View style={styles.ratingRow}>
// // //               <Icon name="star" size={16} color="#F59E0B" />
// // //               <Text style={styles.ratingText}>
// // //                 {getRating(item).toFixed(1)}
// // //               </Text>
// // //               <Text style={styles.mutedText}>
// // //                 ({getReviewCount(item)} reviews)
// // //               </Text>
// // //             </View>
// // //           </View>

// // //           <Icon
// // //             name={slotSelected ? "check-circle" : "radio-button-unchecked"}
// // //             size={25}
// // //             color={slotSelected ? PRIMARY_COLOR : "#CBD5E1"}
// // //           />
// // //         </View>

// // //         <View style={styles.infoRow}>
// // //           <Icon name="school" size={16} color="#64748B" />
// // //           <Text style={styles.infoText}>
// // //             {getInstitute(item)}
// // //           </Text>
// // //         </View>

// // //         <View style={styles.infoRow}>
// // //           <Icon name="grade" size={16} color="#64748B" />
// // //           <Text style={styles.infoText}>
// // //             Grade: {getGrade(item)}
// // //           </Text>
// // //         </View>

// // //         <View style={styles.infoRow}>
// // //           <Icon name="payments" size={16} color={PRIMARY_COLOR} />
// // //           <Text style={styles.feeText}>
// // //             Rs. {getHourlyRate(item)} / hour
// // //           </Text>
// // //         </View>

// // //         <View style={styles.infoRow}>
// // //           <Icon name="place" size={16} color="#64748B" />
// // //           <Text style={styles.infoText}>
// // //             {item?.location || "Location unavailable"}
// // //           </Text>
// // //         </View>

// // //         <View style={styles.infoRow}>
// // //           <Icon name="near-me" size={16} color="#64748B" />
// // //           <Text style={styles.infoText}>
// // //             {getDistance(item).toFixed(2)} km away
// // //           </Text>
// // //         </View>

// // //         {renderLabStatus(item)}
// // //         {renderPreviousTeachers(item)}
// // //         {renderProgrammingLanguages(item)}

// // //         {selected && (
// // //           <View style={styles.planProgressRow}>
// // //             <Icon
// // //               name="event-available"
// // //               size={16}
// // //               color={PRIMARY_COLOR}
// // //             />

// // //             <Text style={styles.planProgressText}>
// // //               Selected slots: {tutorSelectedSlots.length} /{" "}
// // //               {requiredSlots} per week
// // //             </Text>
// // //           </View>
// // //         )}

// // //         <View
// // //           style={[
// // //             styles.slotCard,
// // //             {
// // //               backgroundColor: unavailable ? "#FFFBEB" : "#F0FDF4",
// // //               borderColor: unavailable ? "#FDE68A" : "#BBF7D0",
// // //             },
// // //             slotSelected && styles.slotCardSelected,
// // //           ]}
// // //         >
// // //           <View style={styles.infoRow}>
// // //             <Icon
// // //               name={unavailable ? "cancel" : "check-circle"}
// // //               size={18}
// // //               color={unavailable ? "#B45309" : "#15803D"}
// // //             />

// // //             <Text
// // //               style={{
// // //                 fontSize: 13,
// // //                 fontWeight: "700",
// // //                 color: unavailable ? "#B45309" : "#15803D",
// // //               }}
// // //             >
// // //               {unavailable ? "Slot Unavailable" : "Available Slot"}
// // //             </Text>
// // //           </View>

// // //           <View style={styles.infoRow}>
// // //             <Icon name="event" size={16} color="#475569" />
// // //             <Text style={styles.infoText}>
// // //               {item?.day || "Day unavailable"}
// // //             </Text>
// // //           </View>

// // //           <View style={styles.infoRow}>
// // //             <Icon name="schedule" size={16} color="#475569" />
// // //             <Text style={styles.infoText}>
// // //               {item?.time || "Time unavailable"}
// // //             </Text>
// // //           </View>

// // //           {unavailable && (
// // //             <Text style={styles.warningText}>
// // //               {item?.availability_message ||
// // //                 "Tutor unavailable for this slot."}
// // //             </Text>
// // //           )}
// // //         </View>

// // //         <TouchableOpacity
// // //           style={[
// // //             styles.mainButton,
// // //             slotSelected && { backgroundColor: "#15803D" },
// // //             unavailable && { opacity: 0.5 },
// // //           ]}
// // //           disabled={unavailable}
// // //           onPress={() => toggleTutorSelection(item)}
// // //         >
// // //           <Icon
// // //             name={slotSelected ? "check-circle" : "add-circle-outline"}
// // //             size={19}
// // //             color="#FFFFFF"
// // //           />

// // //           <Text style={styles.mainButtonText}>
// // //             {slotSelected
// // //               ? "Slot Selected (tap to remove)"
// // //               : selected
// // //               ? `Add Slot (${tutorSelectedSlots.length}/${requiredSlots})`
// // //               : "Select Slot"}
// // //           </Text>
// // //         </TouchableOpacity>
// // //       </View>
// // //     );
// // //   };

// // //   // =====================================================
// // //   // MAIN UI
// // //   // =====================================================

// // //   return (
// // //     <SafeAreaView style={styles.container}>
// // //       <StatusBar
// // //         barStyle="dark-content"
// // //         backgroundColor="#F8FAFC"
// // //       />

// // //       {/* HEADER */}

// // //       <View style={styles.topBar}>
// // //         <TouchableOpacity
// // //           style={styles.backButton}
// // //           onPress={() => navigation.goBack()}
// // //         >
// // //           <Icon name="arrow-back" size={22} color="#0F172A" />
// // //         </TouchableOpacity>

// // //         <View style={{ flex: 1, alignItems: "center" }}>
// // //           <Text style={styles.headerSubtitle}>
// // //             TUTOR DISCOVERY
// // //           </Text>

// // //           <Text style={styles.headerTitle} numberOfLines={1}>
// // //             {courseName || "Available Tutors"}
// // //           </Text>
// // //         </View>

// // //         <View style={{ width: 40 }} />
// // //       </View>

// // //       {/* SEARCH */}

// // //       <View style={styles.searchContainer}>
// // //         <Icon name="search" size={20} color="#94A3B8" />

// // //         <TextInput
// // //           placeholder="Search tutor, teacher, institute..."
// // //           placeholderTextColor="#94A3B8"
// // //           value={search}
// // //           onChangeText={setSearch}
// // //           style={styles.searchInput}
// // //         />

// // //         {search.length > 0 && (
// // //           <TouchableOpacity onPress={() => setSearch("")}>
// // //             <Icon name="close" size={19} color="#94A3B8" />
// // //           </TouchableOpacity>
// // //         )}
// // //       </View>

// // //       {/* SORT */}

// // //       <View style={styles.sortSection}>
// // //         <Text style={styles.sortLabel}>Sort by:</Text>

// // //         <View style={styles.sortRow}>
// // //           {SORT_OPTIONS.map(renderSortButton)}
// // //         </View>
// // //       </View>

// // //       {/* PLAN REQUIREMENT BANNER */}

// // //       <View style={styles.planBanner}>
// // //         <Icon name="info-outline" size={18} color={PRIMARY_COLOR} />

// // //         <View style={{ flex: 1, marginLeft: 8 }}>
// // //           <Text style={styles.planBannerTitle}>
// // //             {planTypeState === "Accelerated"
// // //               ? "Fast Track Plan"
// // //               : "Normal Plan"}{" "}
// // //             · select {requiredSlots} slot
// // //             {requiredSlots > 1 ? "s" : ""} per tutor
// // //           </Text>

// // //           <Text style={styles.planBannerText}>
// // //             Only tutors with at least {requiredSlots} common free weekly
// // //             slot{requiredSlots > 1 ? "s" : ""} are shown. Tap{" "}
// // //             {requiredSlots} common slot{requiredSlots > 1 ? "s" : ""} on a
// // //             tutor card to build the weekly schedule, then send the request.
// // //           </Text>
// // //         </View>
// // //       </View>

// // //       {/* SELECTED TUTORS */}

// // //       {selectedTutors.length > 0 && (
// // //         <View style={styles.selectionBar}>
// // //           <View style={{ flex: 1 }}>
// // //             <Text style={styles.selectionTitle}>
// // //               {selectedTutors.length} Tutor(s) Selected
// // //             </Text>

// // //             <Text style={styles.mutedText}>
// // //               {requiredSlots} slot(s) per week per tutor
// // //             </Text>
// // //           </View>

// // //           <TouchableOpacity
// // //             style={styles.clearButton}
// // //             onPress={clearSelectedTutors}
// // //           >
// // //             <Icon name="delete-outline" size={19} color="#64748B" />
// // //           </TouchableOpacity>

// // //           <TouchableOpacity
// // //             style={styles.continueButton}
// // //             onPress={openRequestModal}
// // //           >
// // //             <Text style={styles.continueText}>Continue</Text>
// // //             <Icon name="arrow-forward" size={17} color="#FFFFFF" />
// // //           </TouchableOpacity>
// // //         </View>
// // //       )}


// // //       {/* TUTOR LIST */}

// // //       {loading ? (
// // //         <View style={styles.centerContainer}>
// // //           <ActivityIndicator
// // //             size="large"
// // //             color={PRIMARY_COLOR}
// // //           />
// // //           <Text style={styles.mutedText}>
// // //             Finding tutors nearby...
// // //           </Text>
// // //         </View>
// // //       ) : (
// // //         <FlatList
// // //           data={filteredTutors}
// // //           keyExtractor={(item) => String(item.id)}
// // //           renderItem={renderTutor}
// // //           extraData={selectedTutors}
// // //           showsVerticalScrollIndicator={false}
// // //           keyboardShouldPersistTaps="handled"
// // //           contentContainerStyle={styles.listContent}
// // //           ListEmptyComponent={
// // //             <View style={styles.emptyContainer}>
// // //               <Icon name="search-off" size={42} color="#94A3B8" />
// // //               <Text style={styles.emptyTitle}>
// // //                 No Tutors Available
// // //               </Text>
// // //               <Text style={styles.mutedText}>
// // //                 Try changing your search or sort option.
// // //               </Text>
// // //             </View>
// // //           }
// // //         />
// // //       )}

// // //       {/* ================================================= */}
// // //       {/* REQUEST MODAL */}
// // //       {/* ================================================= */}

// // //       <Modal
// // //         visible={requestModal}
// // //         transparent
// // //         animationType="slide"
// // //         onRequestClose={closeRequestModal}
// // //       >
// // //         <View style={styles.modalOverlay}>
// // //           <View style={styles.modalCard}>
// // //             <View style={styles.modalHeader}>
// // //               <View>
// // //                 <Text style={styles.modalTitle}>
// // //                   Class Request
// // //                 </Text>
// // //                 <Text style={styles.mutedText}>
// // //                   {selectedTutors.length} tutor(s) selected
// // //                 </Text>
// // //               </View>

// // //               <TouchableOpacity
// // //                 onPress={closeRequestModal}
// // //                 disabled={requestLoading}
// // //               >
// // //                 <Icon name="close" size={23} color="#64748B" />
// // //               </TouchableOpacity>
// // //             </View>

// // //             <ScrollView
// // //               contentContainerStyle={styles.modalBody}
// // //               showsVerticalScrollIndicator={false}
// // //               keyboardShouldPersistTaps="handled"
// // //             >
              
// // //             {/* SELECTED TUTORS */}

// // //             <Text style={styles.fieldLabel}>
// // //               Selected Tutors & Individual Schedules
// // //             </Text>

// // //             {selectedTutors.map((tutor, index) => (
// // //               <View
// // //                 key={`${tutor.tutor_id}-${index}`}
// // //                 style={styles.selectedTutorRow}
// // //               >
// // //                 <View style={{ flex: 1 }}>
// // //                   <Text style={styles.teacherName}>
// // //                     {index + 1}. {tutor.tutor_name}
// // //                   </Text>

// // //                   <Text style={styles.mutedText}>
// // //                     {tutor.institute || "Institute unavailable"}
// // //                   </Text>

// // //                   <View style={{ marginTop: 6 }}>
// // //                     {(tutor.slots || []).map((slot, slotIndex) => (
// // //                       <Text
// // //                         key={`${slot.day}-${slot.time}-${slotIndex}`}
// // //                         style={styles.infoText}
// // //                       >
// // //                         Slot {slotIndex + 1}: {slot.day} · {slot.time}
// // //                       </Text>
// // //                     ))}
// // //                   </View>
// // //                 </View>

// // //                 <TouchableOpacity
// // //                   disabled={requestLoading}
// // //                   onPress={() => removeTutorCompletely(tutor.tutor_id)}
// // //                 >
// // //                   <Icon name="close" size={20} color="#64748B" />
// // //                 </TouchableOpacity>
// // //               </View>
// // //             ))}

// // //             {/* INDIVIDUAL SCHEDULE NOTICE */}

// // //             <View style={styles.summaryCard}>
// // //               <Text style={styles.fieldLabel}>
// // //                 Request Queue
// // //               </Text>

// // //               <Text style={styles.infoText}>
// // //                 Total selected tutors: {selectedTutors.length}
// // //               </Text>

// // //               <Text style={styles.infoText}>
// // //                 First tutor: {selectedTutors[0]?.tutor_name || "N/A"}
// // //               </Text>

// // //               <Text style={styles.infoText}>
// // //                 Each tutor receives their own selected day and time.
// // //               </Text>
// // //             </View>

// // //             <View style={styles.notice}>
// // //               <Icon
// // //                 name="info-outline"
// // //                 size={19}
// // //                 color={PRIMARY_COLOR}
// // //               />

// // //               <Text style={styles.noticeText}>
// // //                 The first selected tutor receives your request first.
// // //                 If they reject or do not accept within 2 minutes,
// // //                 the request moves to the next selected tutor.
// // //                 Each tutor keeps their own selected schedule.
// // //               </Text>
// // //             </View>


// // //               {/* SLOT */}

// // //               <View style={styles.summaryCard}>
// // //                 <Text style={styles.fieldLabel}>
// // //                   Weekly Schedule ({requiredSlots} slot
// // //                   {requiredSlots > 1 ? "s" : ""} per week per tutor)
// // //                 </Text>

// // //                 {selectedTutors.map((tutor, tutorIndex) => (
// // //                   <View
// // //                     key={`${tutor.tutor_id}-${tutorIndex}`}
// // //                     style={{ marginTop: 6 }}
// // //                   >
// // //                     <Text style={styles.infoText}>
// // //                       {tutorIndex + 1}. {tutor.tutor_name}
// // //                     </Text>

// // //                     {(tutor.slots || []).map((slot, slotIndex) => (
// // //                       <Text
// // //                         key={`${slot.day}-${slot.time}-${slotIndex}`}
// // //                         style={styles.mutedText}
// // //                       >
// // //                         {"   "}Slot {slotIndex + 1}: {slot.day} ·{" "}
// // //                         {slot.time}
// // //                       </Text>
// // //                     ))}
// // //                   </View>
// // //                 ))}
// // //               </View>

// // //               <View style={styles.notice}>
// // //                 <Icon name="info-outline" size={19} color={PRIMARY_COLOR} />

// // //                 <Text style={styles.noticeText}>
// // //                   The first selected tutor receives your request first.
// // //                   If they do not accept within 2 minutes, the request
// // //                   moves to the next selected tutor.
// // //                 </Text>
// // //               </View>

// // //               {/* LEARNING MODE */}

// // //               {/* <Text style={styles.fieldLabel}>
// // //                 Learning Mode
// // //               </Text>

// // //               <View style={styles.segmentedControl}>
// // //                 {["FullTime", "SpecificTime"].map((mode) => (
// // //                   <TouchableOpacity
// // //                     key={mode}
// // //                     disabled={requestLoading}
// // //                     style={[
// // //                       styles.segmentButton,
// // //                       learningMode === mode &&
// // //                         styles.segmentButtonActive,
// // //                     ]}
// // //                     onPress={() => setLearningMode(mode)}
// // //                   >
// // //                     <Text
// // //                       style={[
// // //                         styles.segmentText,
// // //                         learningMode === mode &&
// // //                           styles.segmentTextActive,
// // //                       ]}
// // //                     >
// // //                       {mode === "FullTime"
// // //                         ? "Full Time"
// // //                         : "Specific Time"}
// // //                     </Text>
// // //                   </TouchableOpacity>
// // //                 ))}
// // //               </View>

// // //               {learningMode === "SpecificTime" && (
// // //                 <View style={styles.durationSection}>
// // //                   <Text style={styles.fieldLabel}>
// // //                     Learning Duration
// // //                   </Text>

// // //                   <TextInput
// // //                     style={styles.textInput}
// // //                     placeholder="Enter duration e.g. 4"
// // //                     placeholderTextColor="#94A3B8"
// // //                     keyboardType="numeric"
// // //                     value={learningDuration}
// // //                     onChangeText={setLearningDuration}
// // //                     editable={!requestLoading}
// // //                   />

// // //                   <Text style={styles.fieldLabel}>
// // //                     Duration Unit
// // //                   </Text>

// // //                   <View style={styles.chipContainer}>
// // //                     {DURATION_UNITS.map((unit) => (
// // //                       <TouchableOpacity
// // //                         key={unit}
// // //                         disabled={requestLoading}
// // //                         style={[
// // //                           styles.chip,
// // //                           learningDurationUnit === unit &&
// // //                             styles.chipActive,
// // //                         ]}
// // //                         onPress={() =>
// // //                           setLearningDurationUnit(unit)
// // //                         }
// // //                       >
// // //                         <Text
// // //                           style={[
// // //                             styles.chipText,
// // //                             learningDurationUnit === unit &&
// // //                               styles.chipTextActive,
// // //                           ]}
// // //                         >
// // //                           {unit}
// // //                         </Text>
// // //                       </TouchableOpacity>
// // //                     ))}
// // //                   </View>
// // //                 </View>
// // //               )} */}

// // //               <Text style={styles.fieldLabel}>Enrolled course plan</Text>
// // //               <Text style={styles.helperText}>
// // //                 {planType === "Accelerated" ? "Fast track" : "Normal"}: {params.planWeeks} weeks · {params.planClassesPerWeek} class(es) per week · 16 classes total.
// // //                 The saved plan will be used for this request. Matching weekly availability is required.
// // //               </Text>

// // //               {/* SUBMIT */}

// // //               <TouchableOpacity
// // //                 style={[
// // //                   styles.submitButton,
// // //                   requestLoading && { opacity: 0.6 },
// // //                 ]}
// // //                 disabled={requestLoading}
// // //                 onPress={sendRequest}
// // //               >
// // //                 {requestLoading ? (
// // //                   <ActivityIndicator color="#FFFFFF" />
// // //                 ) : (
// // //                   <>
// // //                     <Icon
// // //                       name="send"
// // //                       size={18}
// // //                       color="#FFFFFF"
// // //                     />
// // //                     <Text style={styles.submitButtonText}>
// // //                       Send Request to {selectedTutors.length} Tutor(s)
// // //                     </Text>
// // //                   </>
// // //                 )}
// // //               </TouchableOpacity>

// // //               <TouchableOpacity
// // //                 style={styles.cancelButton}
// // //                 disabled={requestLoading}
// // //                 onPress={closeRequestModal}
// // //               >
// // //                 <Text style={styles.cancelButtonText}>
// // //                   Cancel
// // //                 </Text>
// // //               </TouchableOpacity>
// // //             </ScrollView>
// // //           </View>
// // //         </View>
// // //       </Modal>
// // //     </SafeAreaView>
// // //   );
// // // };

// // // // =====================================================
// // // // STYLES
// // // // =====================================================

// // // const styles = StyleSheet.create({
// // //   container: {
// // //     flex: 1,
// // //     backgroundColor: "#F8FAFC",
// // //   },

// // //   topBar: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     justifyContent: "space-between",
// // //     paddingHorizontal: 16,
// // //     paddingVertical: 12,
// // //     backgroundColor: "#FFFFFF",
// // //     borderBottomWidth: 1,
// // //     borderBottomColor: "#F1F5F9",
// // //   },

// // //   backButton: {
// // //     width: 40,
// // //     height: 40,
// // //     borderRadius: 20,
// // //     backgroundColor: "#F1F5F9",
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //   },

// // //   headerSubtitle: {
// // //     fontSize: 11,
// // //     color: "#64748B",
// // //     fontWeight: "600",
// // //   },

// // //   headerTitle: {
// // //     fontSize: 16,
// // //     color: "#0F172A",
// // //     fontWeight: "700",
// // //     marginTop: 3,
// // //   },

// // //   searchContainer: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     backgroundColor: "#FFFFFF",
// // //     borderRadius: 12,
// // //     marginHorizontal: 16,
// // //     marginTop: 12,
// // //     marginBottom: 8,
// // //     paddingHorizontal: 14,
// // //     height: 46,
// // //     borderWidth: 1,
// // //     borderColor: "#E2E8F0",
// // //   },

// // //   searchInput: {
// // //     flex: 1,
// // //     marginLeft: 10,
// // //     fontSize: 14,
// // //     color: "#0F172A",
// // //   },

// // //   sortSection: {
// // //     paddingHorizontal: 13,
// // //     paddingBottom: 12,
// // //   },

// // //   sortLabel: {
// // //     fontSize: 13,
// // //     fontWeight: "700",
// // //     color: "#334155",
// // //     marginBottom: 8,
// // //   },

// // //   sortRow: {
// // //     flexDirection: "row",
// // //     justifyContent: "space-between",
// // //   },

// // //   sortButton: {
// // //     flex: 1,
// // //     marginHorizontal: 3,
// // //     height: 37,
// // //     borderRadius: 20,
// // //     borderWidth: 1,
// // //     borderColor: "#CBD5E1",
// // //     backgroundColor: "#F1F5F9",
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //   },

// // //   sortButtonActive: {
// // //     backgroundColor: PRIMARY_COLOR,
// // //     borderColor: PRIMARY_COLOR,
// // //   },

// // //   sortButtonText: {
// // //     color: "#475569",
// // //     fontSize: 11,
// // //     fontWeight: "600",
// // //   },

// // //   sortButtonTextActive: {
// // //     color: "#FFFFFF",
// // //   },

// // //   selectionBar: {
// // //     marginHorizontal: 16,
// // //     marginBottom: 10,
// // //     padding: 10,
// // //     backgroundColor: "#FFFFFF",
// // //     borderWidth: 1,
// // //     borderColor: "#D1FAE5",
// // //     borderRadius: 12,
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //   },

// // //   selectionTitle: {
// // //     color: "#0F172A",
// // //     fontWeight: "700",
// // //     fontSize: 13,
// // //   },

// // //   clearButton: {
// // //     width: 36,
// // //     height: 36,
// // //     backgroundColor: "#F1F5F9",
// // //     borderRadius: 18,
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //     marginHorizontal: 5,
// // //   },

// // //   continueButton: {
// // //     flexDirection: "row",
// // //     backgroundColor: PRIMARY_COLOR,
// // //     height: 36,
// // //     paddingHorizontal: 11,
// // //     borderRadius: 9,
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //   },

// // //   continueText: {
// // //     color: "#FFFFFF",
// // //     fontSize: 12,
// // //     fontWeight: "700",
// // //     marginRight: 5,
// // //   },

// // //   centerContainer: {
// // //     flex: 1,
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //     gap: 12,
// // //   },

// // //   listContent: {
// // //     paddingHorizontal: 16,
// // //     paddingBottom: 40,
// // //   },

// // //   card: {
// // //     backgroundColor: "#FFFFFF",
// // //     borderRadius: 16,
// // //     padding: 15,
// // //     marginBottom: 15,
// // //     borderWidth: 1,
// // //     borderColor: "#E2E8F0",
// // //     elevation: 2,
// // //   },

// // //   cardSelected: {
// // //     borderColor: PRIMARY_COLOR,
// // //     borderWidth: 2,
// // //   },

// // //   cardHeader: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //   },

// // //   avatar: {
// // //     width: 44,
// // //     height: 44,
// // //     borderRadius: 22,
// // //     backgroundColor: "#E0F2FE",
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //   },

// // //   avatarText: {
// // //     fontSize: 18,
// // //     fontWeight: "700",
// // //     color: PRIMARY_COLOR,
// // //   },

// // //   tutorName: {
// // //     fontSize: 16,
// // //     fontWeight: "700",
// // //     color: "#0F172A",
// // //   },

// // //   ratingRow: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     marginTop: 3,
// // //     gap: 4,
// // //   },

// // //   ratingText: {
// // //     fontSize: 13,
// // //     fontWeight: "700",
// // //     color: "#0F172A",
// // //   },

// // //   infoRow: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     marginTop: 9,
// // //   },

// // //   infoText: {
// // //     fontSize: 12,
// // //     color: "#475569",
// // //     marginLeft: 7,
// // //     flex: 1,
// // //   },

// // //   feeText: {
// // //     color: PRIMARY_COLOR,
// // //     fontSize: 13,
// // //     fontWeight: "700",
// // //     marginLeft: 7,
// // //   },

// // //   extraSection: {
// // //     marginTop: 12,
// // //     padding: 11,
// // //     backgroundColor: "#F8FAFC",
// // //     borderRadius: 11,
// // //     borderWidth: 1,
// // //     borderColor: "#E2E8F0",
// // //   },

// // //   sectionHeading: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     marginBottom: 8,
// // //   },

// // //   sectionTitle: {
// // //     fontSize: 13,
// // //     fontWeight: "700",
// // //     color: "#334155",
// // //     marginLeft: 7,
// // //   },

// // //   teacherItem: {
// // //     flexDirection: "row",
// // //     alignItems: "flex-start",
// // //     borderTopWidth: 1,
// // //     borderTopColor: "#E2E8F0",
// // //     paddingVertical: 8,
// // //   },

// // //   teacherName: {
// // //     fontSize: 13,
// // //     color: "#0F172A",
// // //     fontWeight: "700",
// // //   },

// // //   smallText: {
// // //     fontSize: 11,
// // //     color: "#64748B",
// // //     marginTop: 3,
// // //   },

// // //   mutedText: {
// // //     fontSize: 11,
// // //     color: "#64748B",
// // //     marginTop: 3,
// // //   },

// // //   chipContainer: {
// // //     flexDirection: "row",
// // //     flexWrap: "wrap",
// // //     gap: 7,
// // //   },

// // //   chip: {
// // //     backgroundColor: "#E0F2FE",
// // //     paddingHorizontal: 10,
// // //     paddingVertical: 7,
// // //     borderRadius: 8,
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //     borderWidth: 1,
// // //     borderColor: "#BAE6FD",
// // //   },

// // //   chipActive: {
// // //     backgroundColor: "#E8F5F2",
// // //     borderColor: PRIMARY_COLOR,
// // //   },

// // //   chipText: {
// // //     color: "#075985",
// // //     fontSize: 12,
// // //     fontWeight: "600",
// // //   },

// // //   chipTextActive: {
// // //     color: PRIMARY_COLOR,
// // //   },

// // //   labBadge: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     padding: 9,
// // //     borderRadius: 8,
// // //   },

// // //   slotCard: {
// // //     marginTop: 12,
// // //     padding: 12,
// // //     borderWidth: 1,
// // //     borderRadius: 11,
// // //   },

// // //   slotCardSelected: {
// // //     borderWidth: 2,
// // //     borderColor: PRIMARY_COLOR,
// // //     backgroundColor: "#ECFDF5",
// // //   },

// // //   planProgressRow: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     marginTop: 10,
// // //   },

// // //   planProgressText: {
// // //     marginLeft: 7,
// // //     fontSize: 12,
// // //     fontWeight: "700",
// // //     color: PRIMARY_COLOR,
// // //   },

// // //   planBanner: {
// // //     flexDirection: "row",
// // //     alignItems: "flex-start",
// // //     backgroundColor: "#ECFDF5",
// // //     borderWidth: 1,
// // //     borderColor: "#A7F3D0",
// // //     borderRadius: 12,
// // //     padding: 12,
// // //     marginHorizontal: 16,
// // //     marginTop: 8,
// // //   },

// // //   planBannerTitle: {
// // //     fontSize: 13,
// // //     fontWeight: "800",
// // //     color: "#065F46",
// // //   },

// // //   planBannerText: {
// // //     fontSize: 11.5,
// // //     color: "#047857",
// // //     marginTop: 3,
// // //     lineHeight: 16,
// // //   },

// // //   warningText: {
// // //     color: "#B45309",
// // //     fontSize: 11,
// // //     marginTop: 8,
// // //   },

// // //   mainButton: {
// // //     backgroundColor: PRIMARY_COLOR,
// // //     height: 44,
// // //     borderRadius: 10,
// // //     flexDirection: "row",
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //     marginTop: 13,
// // //   },

// // //   mainButtonText: {
// // //     color: "#FFFFFF",
// // //     fontWeight: "700",
// // //     fontSize: 13,
// // //     marginLeft: 7,
// // //   },

// // //   emptyContainer: {
// // //     alignItems: "center",
// // //     paddingVertical: 50,
// // //   },

// // //   emptyTitle: {
// // //     fontSize: 16,
// // //     fontWeight: "700",
// // //     color: "#0F172A",
// // //     marginTop: 12,
// // //   },

// // //   modalOverlay: {
// // //     flex: 1,
// // //     backgroundColor: "rgba(15,23,42,0.55)",
// // //     justifyContent: "center",
// // //     padding: 16,
// // //   },

// // //   modalCard: {
// // //     backgroundColor: "#FFFFFF",
// // //     borderRadius: 18,
// // //     maxHeight: "92%",
// // //     overflow: "hidden",
// // //   },

// // //   modalHeader: {
// // //     flexDirection: "row",
// // //     justifyContent: "space-between",
// // //     alignItems: "center",
// // //     padding: 17,
// // //     borderBottomWidth: 1,
// // //     borderBottomColor: "#E2E8F0",
// // //   },

// // //   modalTitle: {
// // //     fontSize: 18,
// // //     fontWeight: "700",
// // //     color: "#0F172A",
// // //   },

// // //   modalBody: {
// // //     padding: 17,
// // //     paddingBottom: 25,
// // //   },

// // //   selectedTutorRow: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     padding: 11,
// // //     borderWidth: 1,
// // //     borderColor: "#E2E8F0",
// // //     borderRadius: 9,
// // //     backgroundColor: "#F8FAFC",
// // //     marginBottom: 7,
// // //   },

// // //   summaryCard: {
// // //     padding: 12,
// // //     borderRadius: 10,
// // //     backgroundColor: "#F8FAFC",
// // //     borderWidth: 1,
// // //     borderColor: "#E2E8F0",
// // //     marginVertical: 12,
// // //   },

// // //   fieldLabel: {
// // //     fontSize: 13,
// // //     color: "#334155",
// // //     fontWeight: "700",
// // //     marginTop: 12,
// // //     marginBottom: 8,
// // //   },

// // //   notice: {
// // //     flexDirection: "row",
// // //     alignItems: "flex-start",
// // //     padding: 11,
// // //     borderRadius: 9,
// // //     backgroundColor: "#F0FDFA",
// // //     borderWidth: 1,
// // //     borderColor: "#CCFBF1",
// // //     marginVertical: 12,
// // //   },

// // //   noticeText: {
// // //     flex: 1,
// // //     marginLeft: 8,
// // //     fontSize: 12,
// // //     lineHeight: 18,
// // //     color: "#115E59",
// // //   },

// // //   successNotice: {
// // //     flexDirection: "row",
// // //     alignItems: "flex-start",
// // //     backgroundColor: "#DCFCE7",
// // //     padding: 11,
// // //     borderRadius: 9,
// // //     marginBottom: 12,
// // //   },

// // //   successNoticeText: {
// // //     flex: 1,
// // //     marginLeft: 8,
// // //     fontSize: 12,
// // //     color: "#166534",
// // //     lineHeight: 17,
// // //   },

// // //   helperText: {
// // //     fontSize: 11,
// // //     color: "#64748B",
// // //     lineHeight: 17,
// // //     marginBottom: 10,
// // //   },

// // //   segmentedControl: {
// // //     flexDirection: "row",
// // //     backgroundColor: "#F1F5F9",
// // //     borderRadius: 10,
// // //     padding: 3,
// // //     marginVertical: 9,
// // //   },

// // //   segmentButton: {
// // //     flex: 1,
// // //     paddingVertical: 11,
// // //     alignItems: "center",
// // //     borderRadius: 8,
// // //   },

// // //   segmentButtonActive: {
// // //     backgroundColor: "#FFFFFF",
// // //     elevation: 2,
// // //   },

// // //   segmentText: {
// // //     color: "#64748B",
// // //     fontSize: 13,
// // //     fontWeight: "600",
// // //   },

// // //   segmentTextActive: {
// // //     color: PRIMARY_COLOR,
// // //     fontWeight: "700",
// // //   },

// // //   durationSection: {
// // //     marginTop: 5,
// // //     marginBottom: 12,
// // //   },

// // //   textInput: {
// // //     height: 45,
// // //     borderWidth: 1,
// // //     borderColor: "#CBD5E1",
// // //     borderRadius: 9,
// // //     paddingHorizontal: 12,
// // //     fontSize: 14,
// // //     color: "#0F172A",
// // //     marginBottom: 10,
// // //     backgroundColor: "#FFFFFF",
// // //   },

// // //   submitButton: {
// // //     backgroundColor: PRIMARY_COLOR,
// // //     minHeight: 47,
// // //     borderRadius: 10,
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //     marginTop: 16,
// // //     gap: 8,
// // //   },

// // //   submitButtonText: {
// // //     color: "#FFFFFF",
// // //     fontWeight: "700",
// // //     fontSize: 13,
// // //   },

// // //   cancelButton: {
// // //     height: 43,
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //     marginTop: 5,
// // //   },

// // //   cancelButtonText: {
// // //     fontSize: 14,
// // //     fontWeight: "600",
// // //     color: "#64748B",
// // //   },
// // // });

// // // export default StudentFindTutor;

















































































// // // // import React, { useEffect, useMemo, useState } from "react";
// // // // import {
// // // //   View,
// // // //   Text,
// // // //   StyleSheet,
// // // //   SafeAreaView,
// // // //   TextInput,
// // // //   FlatList,
// // // //   TouchableOpacity,
// // // //   ActivityIndicator,
// // // //   Alert,
// // // //   Modal,
// // // //   ScrollView,
// // // //   StatusBar,
// // // //   Platform,
// // // // } from "react-native";

// // // // import Icon from "react-native-vector-icons/MaterialIcons";
// // // // import AsyncStorage from "@react-native-async-storage/async-storage";

// // // // import colors from "../utils/colors";
// // // // import { BASE_URL } from "../../config/api";

// // // // const PRIMARY_COLOR = colors?.primary || "#1E8E7E";

// // // // const DURATION_UNITS = ["Days", "Weeks", "Months"];

// // // // const SORT_OPTIONS = [
// // // //   { key: "institute", label: "Institute" },
// // // //   { key: "feedback", label: "Feedback" },
// // // //   { key: "grade", label: "Grade" },
// // // //   { key: "fee", label: "Fee" },
// // // // ];

// // // // const StudentFindTutor = ({ navigation, route }) => {
// // // //   const params = route?.params || {};

// // // //   const {
// // // //     courseId,
// // // //     courseName,
// // // //     userLat,
// // // //     userLng,
// // // //   } = params;

// // // //   // Admin's original course settings, if supplied by previous screen.
// // // //   const standardDurationWeeks = Number(
// // // //     params.standardDurationWeeks ??
// // // //     params.standard_duration_weeks ??
// // // //     0
// // // //   );

// // // //   const standardClassesPerWeek = Number(
// // // //     params.standardClassesPerWeek ??
// // // //     params.standard_classes_per_week ??
// // // //     0
// // // //   );

// // // //   const hasStandardPlan =
// // // //     Number.isInteger(standardDurationWeeks) &&
// // // //     standardDurationWeeks > 0 &&
// // // //     Number.isInteger(standardClassesPerWeek) &&
// // // //     standardClassesPerWeek > 0;

// // // //   const originalTotalClasses = hasStandardPlan
// // // //     ? standardDurationWeeks * standardClassesPerWeek
// // // //     : null;

// // // //   // =====================================================
// // // //   // STATES
// // // //   // =====================================================

// // // //   const [tutorsData, setTutorsData] = useState([]);
// // // //   const [loading, setLoading] = useState(true);
// // // //   const [search, setSearch] = useState("");
// // // //   const [sortBy, setSortBy] = useState("feedback");

// // // //   const [selectedTutors, setSelectedTutors] = useState([]);
// // // //   const [selectedRequestDay, setSelectedRequestDay] = useState("");
// // // //   const [selectedRequestTime, setSelectedRequestTime] = useState("");

// // // //   const [requestModal, setRequestModal] = useState(false);
// // // //   const [requestLoading, setRequestLoading] = useState(false);

// // // //   const [learningMode, setLearningMode] = useState("FullTime");
// // // //   const [learningDuration, setLearningDuration] = useState("");
// // // //   const [learningDurationUnit, setLearningDurationUnit] =
// // // //     useState("Weeks");

// // // //   const planType = params.planType;

// // // //   // =====================================================
// // // //   // FETCH VISITING TUTORS
// // // //   // =====================================================

// // // //   useEffect(() => {
// // // //     fetchTutors(sortBy);
// // // //     // eslint-disable-next-line react-hooks/exhaustive-deps
// // // //   }, [sortBy, courseId, userLat, userLng]);

// // // //   const fetchTutors = async (selectedSort = "feedback") => {
// // // //     try {
// // // //       setLoading(true);

// // // //       if (!courseId || userLat == null || userLng == null) {
// // // //         setTutorsData([]);
// // // //         Alert.alert(
// // // //           "Missing Information",
// // // //           "Course or student location is missing."
// // // //         );
// // // //         return;
// // // //       }

// // // //       const latitude = Number(userLat);
// // // //       const longitude = Number(userLng);

// // // //       if (
// // // //         !Number.isFinite(latitude) ||
// // // //         !Number.isFinite(longitude) ||
// // // //         latitude < -90 ||
// // // //         latitude > 90 ||
// // // //         longitude < -180 ||
// // // //         longitude > 180
// // // //       ) {
// // // //         setTutorsData([]);
// // // //         Alert.alert(
// // // //           "Invalid Location",
// // // //           "Please provide a valid student location."
// // // //         );
// // // //         return;
// // // //       }

// // // //       const token = await AsyncStorage.getItem("token");

// // // //       if (!token) {
// // // //         setTutorsData([]);
// // // //         Alert.alert(
// // // //           "Authentication Error",
// // // //           "Your session has expired. Please login again."
// // // //         );
// // // //         return;
// // // //       }

// // // //       const url =
// // // //         `${BASE_URL}/Student/search-by-time-location-visiting-tutor` +
// // // //         `?userLat=${encodeURIComponent(latitude)}` +
// // // //         `&userLng=${encodeURIComponent(longitude)}` +
// // // //         `&courseId=${encodeURIComponent(courseId)}` +
// // // //         `&sortBy=${encodeURIComponent(selectedSort)}`;

// // // //       console.log("SEARCH VISITING TUTORS:", url);

// // // //       const response = await fetch(url, {
// // // //         method: "GET",
// // // //         headers: {
// // // //           Accept: "application/json",
// // // //           Authorization: `Bearer ${token}`,
// // // //         },
// // // //       });

// // // //       const responseText = await response.text();

// // // //       let data = {};

// // // //       try {
// // // //         data = responseText ? JSON.parse(responseText) : {};
// // // //       } catch {
// // // //         data = { message: responseText };
// // // //       }

// // // //       console.log("SEARCH STATUS:", response.status);
// // // //       console.log("SEARCH RESPONSE:", data);

// // // //       if (!response.ok) {
// // // //         setTutorsData([]);
// // // //         Alert.alert(
// // // //           "Search Failed",
// // // //           data?.message || "Unable to find available tutors."
// // // //         );
// // // //         return;
// // // //       }

// // // //       setTutorsData(
// // // //         Array.isArray(data?.tutors) ? data.tutors : []
// // // //       );
// // // //     } catch (error) {
// // // //       console.log("FETCH TUTORS ERROR:", error);
// // // //       setTutorsData([]);

// // // //       Alert.alert(
// // // //         "Connection Error",
// // // //         "Unable to connect to the server. Please try again."
// // // //       );
// // // //     } finally {
// // // //       setLoading(false);
// // // //     }
// // // //   };

// // // //   // =====================================================
// // // //   // HELPERS
// // // //   // =====================================================

// // // //   const getInstitute = (item) =>
// // // //     item?.institute || "Institute unavailable";

// // // //   const getGrade = (item) => item?.grade || "N/A";

// // // //   const getHourlyRate = (item) => {
// // // //     const value = Number(item?.hourly_rate ?? 0);
// // // //     return Number.isFinite(value) ? value : 0;
// // // //   };

// // // //   const getRating = (item) => {
// // // //     const value = Number(item?.average_rating ?? 0);
// // // //     return Number.isFinite(value) ? value : 0;
// // // //   };

// // // //   const getReviewCount = (item) => {
// // // //     const value = Number(item?.total_reviews ?? 0);
// // // //     return Number.isFinite(value) ? value : 0;
// // // //   };

// // // //   const getDistance = (item) => {
// // // //     const value = Number(item?.distance ?? 0);
// // // //     return Number.isFinite(value) ? value : 0;
// // // //   };

// // // //   const getPreviousTeachers = (item) =>
// // // //     Array.isArray(item?.previous_teachers)
// // // //       ? item.previous_teachers
// // // //       : [];

// // // //   const getProgrammingLanguages = (item) =>
// // // //     Array.isArray(item?.programming_languages)
// // // //       ? item.programming_languages
// // // //       : [];

// // // //   const isTutorSelected = (tutorId) =>
// // // //     selectedTutors.some(
// // // //       (tutor) => Number(tutor.tutor_id) === Number(tutorId)
// // // //     );

// // // //   const clearSelectedTutors = () => {
// // // //     setSelectedTutors([]);
// // // //     setSelectedRequestDay("");
// // // //     setSelectedRequestTime("");
// // // //     setRequestModal(false);
// // // //   };


// // // //   const resetRequestFields = () => {
// // // //     setLearningMode("FullTime");
// // // //     setLearningDuration("");
// // // //     setLearningDurationUnit("Weeks");
// // // //   };

// // // //   // =====================================================
// // // //   // SELECT / UNSELECT TUTOR
// // // //   // =====================================================

  
// // // // const toggleTutorSelection = (item) => {
// // // //   const tutorId = Number(item?.tutor_id);

// // // //   if (!Number.isInteger(tutorId) || tutorId <= 0) {
// // // //     Alert.alert("Error", "Invalid tutor selected.");
// // // //     return;
// // // //   }

// // // //   if (isTutorSelected(tutorId)) {
// // // //     const updated = selectedTutors.filter(
// // // //       (tutor) => Number(tutor.tutor_id) !== tutorId
// // // //     );

// // // //     setSelectedTutors(updated);

// // // //     // Keep the first selected tutor's schedule for compatibility
// // // //     setSelectedRequestDay(updated[0]?.day || "");
// // // //     setSelectedRequestTime(updated[0]?.time || "");

// // // //     if (updated.length === 0) {
// // // //       setRequestModal(false);
// // // //     }

// // // //     return;
// // // //   }

// // // //   if (item?.is_available === false) {
// // // //     Alert.alert(
// // // //       "Tutor Unavailable",
// // // //       item?.availability_message ||
// // // //         "This tutor is unavailable for this slot."
// // // //     );
// // // //     return;
// // // //   }

// // // //   const itemDay = String(item?.day || "").trim();
// // // //   const itemTime = String(item?.time || "").trim();

// // // //   if (!itemDay || !itemTime) {
// // // //     Alert.alert(
// // // //       "Invalid Schedule",
// // // //       "Tutor day or time is missing."
// // // //     );
// // // //     return;
// // // //   }

// // // //   const selectedTutor = {
// // // //     tutor_id: tutorId,
// // // //     tutor_name: item?.tutor_name || "Tutor",
// // // //     location: item?.location || "",
// // // //     distance: item?.distance ?? 0,
// // // //     tutor_radius: item?.tutor_radius ?? 0,
// // // //     institute: item?.institute || "",
// // // //     grade: item?.grade || "",
// // // //     hourly_rate: item?.hourly_rate ?? 0,
// // // //     average_rating: item?.average_rating ?? 0,
// // // //     total_reviews: item?.total_reviews ?? 0,
// // // //     lab_completed: item?.lab_completed === true,
// // // //     previous_teachers: getPreviousTeachers(item),
// // // //     programming_languages: getProgrammingLanguages(item),

// // // //     // Individual tutor schedule
// // // //     day: itemDay,
// // // //     time: itemTime,

// // // //     is_available: item?.is_available !== false,
// // // //   };

// // // //   setSelectedTutors((previous) => {
// // // //     const updated = [...previous, selectedTutor];

// // // //     // Keep first tutor schedule for compatibility
// // // //     setSelectedRequestDay(updated[0]?.day || "");
// // // //     setSelectedRequestTime(updated[0]?.time || "");

// // // //     return updated;
// // // //   });
// // // // };


// // // //   // =====================================================
// // // //   // REQUEST MODAL
// // // //   // =====================================================

  
// // // // const openRequestModal = () => {
// // // //   if (selectedTutors.length === 0) {
// // // //     Alert.alert(
// // // //       "Select Tutor",
// // // //       "Please select at least one tutor."
// // // //     );
// // // //     return;
// // // //   }

// // // //   const invalidTutor = selectedTutors.find(
// // // //     (tutor) =>
// // // //       !tutor.tutor_id ||
// // // //       !String(tutor.day || "").trim() ||
// // // //       !String(tutor.time || "").trim()
// // // //   );

// // // //   if (invalidTutor) {
// // // //     Alert.alert(
// // // //       "Missing Schedule",
// // // //       `Schedule is missing for ${invalidTutor.tutor_name || "a selected tutor"}.`
// // // //     );
// // // //     return;
// // // //   }

// // // //   resetRequestFields();
// // // //   setRequestModal(true);
// // // // };


// // // //   const closeRequestModal = () => {
// // // //     if (requestLoading) return;

// // // //     setRequestModal(false);
// // // //     resetRequestFields();
// // // //   };

// // // //   // =====================================================
// // // //   // DATE VALIDATION
// // // //   // =====================================================

// // // //   const validateStartDate = (dateString) => {
// // // //     const value = String(dateString || "").trim();

// // // //     const match = value.match(
// // // //       /^(\d{4})-(\d{2})-(\d{2})$/
// // // //     );

// // // //     if (!match) {
// // // //       return {
// // // //         valid: false,
// // // //         message: "Enter date in YYYY-MM-DD format.",
// // // //       };
// // // //     }

// // // //     const year = Number(match[1]);
// // // //     const month = Number(match[2]);
// // // //     const day = Number(match[3]);

// // // //     const parsed = new Date(year, month - 1, day);

// // // //     const validCalendarDate =
// // // //       parsed.getFullYear() === year &&
// // // //       parsed.getMonth() === month - 1 &&
// // // //       parsed.getDate() === day;

// // // //     if (!validCalendarDate) {
// // // //       return {
// // // //         valid: false,
// // // //         message: "Please enter a valid calendar date.",
// // // //       };
// // // //     }

// // // //     const today = new Date();
// // // //     today.setHours(0, 0, 0, 0);

// // // //     if (parsed < today) {
// // // //       return {
// // // //         valid: false,
// // // //         message: "Start date cannot be in the past.",
// // // //       };
// // // //     }

// // // //     return { valid: true, value };
// // // //   };

// // // //   // =====================================================
// // // //   // CREATE REQUEST - MATCHES BACKEND DTO
// // // //   // =====================================================

  
// // // // const sendRequest = async () => {
// // // //   if (requestLoading) return;

// // // //   try {
// // // //     // STEP 1: Basic validation

// // // //     if (!courseId) {
// // // //       Alert.alert("Validation Error", "Course is not selected.");
// // // //       return;
// // // //     }

// // // //     if (selectedTutors.length === 0) {
// // // //       Alert.alert("Validation Error", "Select at least one tutor.");
// // // //       return;
// // // //     }

// // // //     // STEP 2: Validate individual tutor schedules

// // // //     const invalidTutor = selectedTutors.find(
// // // //       (tutor) =>
// // // //         !Number.isInteger(Number(tutor.tutor_id)) ||
// // // //         Number(tutor.tutor_id) <= 0 ||
// // // //         !String(tutor.day || "").trim() ||
// // // //         !String(tutor.time || "").trim()
// // // //     );

// // // //     if (invalidTutor) {
// // // //       Alert.alert(
// // // //         "Invalid Schedule",
// // // //         `Day or time is missing for ${invalidTutor.tutor_name || "a selected tutor"}.`
// // // //       );
// // // //       return;
// // // //     }

// // // //     // STEP 3: Learning mode

// // // //     if (
// // // //       learningMode !== "FullTime" &&
// // // //       learningMode !== "SpecificTime"
// // // //     ) {
// // // //       Alert.alert("Validation Error", "Invalid learning mode.");
// // // //       return;
// // // //     }

// // // //     // STEP 4: Learning duration

// // // //     let durationValue = null;
// // // //     let durationUnitValue = null;

// // // //     if (learningMode === "SpecificTime") {
// // // //       const parsedDuration = Number(
// // // //         String(learningDuration).trim()
// // // //       );

// // // //       if (
// // // //         !String(learningDuration).trim() ||
// // // //         !Number.isFinite(parsedDuration) ||
// // // //         parsedDuration <= 0
// // // //       ) {
// // // //         Alert.alert(
// // // //           "Invalid Duration",
// // // //           "Enter a duration greater than zero."
// // // //         );
// // // //         return;
// // // //       }

// // // //       durationValue = parsedDuration;
// // // //       durationUnitValue = learningDurationUnit;
// // // //     }

// // // //     // STEP 5: Individual tutor requests
// // // //     // Preserve selected order because backend creates tutor sequence
// // // //     // according to the order of tutor_requests.

// // // //     const tutorRequests = [];
// // // //     const uniqueTutorIds = new Set();

// // // //     for (const tutor of selectedTutors) {
// // // //       const tutorId = Number(tutor.tutor_id);

// // // //       if (!Number.isInteger(tutorId) || tutorId <= 0) {
// // // //         Alert.alert(
// // // //           "Validation Error",
// // // //           "Invalid tutor selected."
// // // //         );
// // // //         return;
// // // //       }

// // // //       if (uniqueTutorIds.has(tutorId)) {
// // // //         Alert.alert(
// // // //           "Duplicate Tutor",
// // // //           "A tutor cannot be selected more than once."
// // // //         );
// // // //         return;
// // // //       }

// // // //       uniqueTutorIds.add(tutorId);

// // // //       tutorRequests.push({
// // // //         tutor_id: tutorId,
// // // //         day: String(tutor.day).trim(),
// // // //         time: String(tutor.time).trim(),
// // // //       });
// // // //     }

// // // //     if (tutorRequests.length === 0) {
// // // //       Alert.alert(
// // // //         "Validation Error",
// // // //         "No valid tutor selected."
// // // //       );
// // // //       return;
// // // //     }

// // // //     // The backend obtains the saved plan from the enrollment.

// // // //     // STEP 9: EXACT REQUEST BODY
// // // //     // Matches the new CreateRequestDto.

// // // //     const requestBody = {
// // // //       course_id: Number(courseId),

// // // //       // Every tutor has an individual day and time
// // // //       tutor_requests: tutorRequests,

// // // //       learning_mode: learningMode,
// // // //       learning_duration: durationValue,
// // // //       learning_duration_unit: durationUnitValue,

// // // //     };

// // // //     console.log(
// // // //       "CREATE REQUEST BODY:",
// // // //       JSON.stringify(requestBody, null, 2)
// // // //     );

// // // //     // STEP 10: Authentication

// // // //     const token = await AsyncStorage.getItem("token");

// // // //     if (!token) {
// // // //       Alert.alert(
// // // //         "Authentication Error",
// // // //         "Your login session has expired. Please login again."
// // // //       );
// // // //       return;
// // // //     }

// // // //     // STEP 11: API CALL

// // // //     setRequestLoading(true);

// // // //     const response = await fetch(
// // // //       `${BASE_URL}/Student/create-request`,
// // // //       {
// // // //         method: "POST",
// // // //         headers: {
// // // //           Accept: "application/json",
// // // //           "Content-Type": "application/json",
// // // //           Authorization: `Bearer ${token}`,
// // // //         },
// // // //         body: JSON.stringify(requestBody),
// // // //       }
// // // //     );

// // // //     const responseText = await response.text();

// // // //     let data = {};

// // // //     try {
// // // //       data = responseText
// // // //         ? JSON.parse(responseText)
// // // //         : {};
// // // //     } catch {
// // // //       data = {
// // // //         message: responseText || "Unknown server response.",
// // // //       };
// // // //     }

// // // //     console.log("CREATE REQUEST STATUS:", response.status);

// // // //     console.log(
// // // //       "CREATE REQUEST RESPONSE:",
// // // //       JSON.stringify(data, null, 2)
// // // //     );

// // // //     // STEP 12: SUCCESS RESPONSE

// // // //     if (response.ok && data?.success === true) {
// // // //       let successMessage =
// // // //         data?.message || "Tutor request created successfully.";

// // // //       successMessage +=
// // // //         `\n\nRequest Group ID: ${data?.request_group_id ?? "N/A"}`;

// // // //       successMessage +=
// // // //         `\nRequest ID: ${data?.request_id ?? "N/A"}`;

// // // //       successMessage +=
// // // //         `\nCourse Plan ID: ${data?.plan_id ?? "N/A"}`;

// // // //       successMessage +=
// // // //         `\n\nTotal Tutors: ${data?.total_tutors ?? tutorRequests.length}`;

// // // //       successMessage +=
// // // //         `\nCurrent Tutor: #${data?.current_tutor_id ?? "N/A"}`;

// // // //       successMessage +=
// // // //         `\nTutor Sequence: ${data?.current_tutor_sequence ?? 1}`;

// // // //       successMessage +=
// // // //         `\nPlan Type: ${data?.plan_type ?? planType}`;

// // // //       successMessage +=
// // // //         `\n\nOriginal Duration: ${data?.original_duration_weeks ?? "N/A"} weeks`;

// // // //       successMessage +=
// // // //         `\nOriginal Classes/Week: ${data?.original_classes_per_week ?? "N/A"}`;

// // // //       successMessage +=
// // // //         `\nRequested Duration: ${data?.requested_duration_weeks ?? "N/A"} weeks`;

// // // //       successMessage +=
// // // //         `\nRequested Classes/Week: ${data?.requested_classes_per_week ?? "N/A"}`;

// // // //       successMessage +=
// // // //         `\nTotal Classes: ${data?.total_classes ?? "N/A"}`;

// // // //       successMessage +=
// // // //         `\nStart Date: ${data?.start_date ?? "N/A"}`;

// // // //       // Show each tutor's individual schedule

// // // //       const returnedTutorRequests = Array.isArray(data?.tutor_requests)
// // // //         ? data.tutor_requests
// // // //         : [];

// // // //       if (returnedTutorRequests.length > 0) {
// // // //         successMessage += "\n\nSelected Tutor Schedules:";

// // // //         returnedTutorRequests.forEach((tutor, index) => {
// // // //           successMessage +=
// // // //             `\n\n${index + 1}. Tutor #${tutor.tutor_id}` +
// // // //             `\nDay: ${tutor.day}` +
// // // //             `\nTime: ${tutor.time}` +
// // // //             `\nStatus: ${tutor.status}`;
// // // //         });
// // // //       }

// // // //       if (data?.response_deadline) {
// // // //         successMessage +=
// // // //           "\n\nThe first selected tutor has 2 minutes to accept your request.";
// // // //       }

// // // //       // Clear screen selection only after successful request.

// // // //       setRequestModal(false);
// // // //       clearSelectedTutors();
// // // //       resetRequestFields();

// // // //       Alert.alert(
// // // //         "Request Sent Successfully",
// // // //         successMessage,
// // // //         [
// // // //           {
// // // //             text: "OK",
// // // //             onPress: () => {
// // // //               // Keep user on this screen.
// // // //               // Refresh tutor availability.
// // // //               fetchTutors(sortBy);
// // // //             },
// // // //           },
// // // //         ]
// // // //       );

// // // //       return;
// // // //     }

// // // //     // STEP 13: BACKEND VALIDATION ERRORS

// // // //     const serverMessage =
// // // //       data?.message ||
// // // //       data?.error ||
// // // //       data?.title ||
// // // //       data?.detail ||
// // // //       `Server returned HTTP ${response.status}.`;

// // // //     let extraMessage = "";

// // // //     if (data?.request_group_id) {
// // // //       extraMessage +=
// // // //         `\n\nExisting Request Group ID: ${data.request_group_id}`;
// // // //     }

// // // //     if (
// // // //       Array.isArray(data?.missing_tutor_ids) &&
// // // //       data.missing_tutor_ids.length > 0
// // // //     ) {
// // // //       extraMessage +=
// // // //         `\n\nMissing Tutor IDs: ${data.missing_tutor_ids.join(", ")}`;
// // // //     }

// // // //     if (
// // // //       Array.isArray(data?.duplicate_tutor_ids) &&
// // // //       data.duplicate_tutor_ids.length > 0
// // // //     ) {
// // // //       extraMessage +=
// // // //         `\n\nDuplicate Tutor IDs: ${data.duplicate_tutor_ids.join(", ")}`;
// // // //     }

// // // //     if (data?.original_total_classes != null) {
// // // //       extraMessage +=
// // // //         `\n\nOriginal Total Classes: ${data.original_total_classes}`;
// // // //     }

// // // //     if (data?.requested_total_classes != null) {
// // // //       extraMessage +=
// // // //         `\nRequested Total Classes: ${data.requested_total_classes}`;
// // // //     }

// // // //     if (data?.error) {
// // // //       extraMessage += `\n\nDetails: ${data.error}`;
// // // //     }

// // // //     Alert.alert(
// // // //       `Request Failed (${response.status})`,
// // // //       serverMessage + extraMessage
// // // //     );
// // // //   } catch (error) {
// // // //     console.log("CREATE REQUEST ERROR:", error);

// // // //     Alert.alert(
// // // //       "Request Failed",
// // // //       error?.message || "Unable to connect to the server."
// // // //     );
// // // //   } finally {
// // // //     setRequestLoading(false);
// // // //   }
// // // // };


// // // //   // =====================================================
// // // //   // FLATTEN TUTOR RESPONSE
// // // //   // =====================================================

// // // //   const flattenedTutors = useMemo(() => {
// // // //     return tutorsData.flatMap((tutor) => {
// // // //       const slots = Array.isArray(tutor?.common_slots)
// // // //         ? tutor.common_slots
// // // //         : [];

// // // //       const information = {
// // // //         tutor_id: tutor?.tutor_id,
// // // //         tutor_name: tutor?.tutor_name,
// // // //         location: tutor?.location,
// // // //         distance: tutor?.distance,
// // // //         tutor_radius: tutor?.tutor_radius,
// // // //         institute: tutor?.institute,
// // // //         grade: tutor?.grade,
// // // //         hourly_rate: tutor?.hourly_rate,
// // // //         average_rating: tutor?.average_rating,
// // // //         total_reviews: tutor?.total_reviews,
// // // //         lab_completed: tutor?.lab_completed === true,
// // // //         previous_teachers: getPreviousTeachers(tutor),
// // // //         programming_languages: getProgrammingLanguages(tutor),
// // // //       };

// // // //       if (slots.length === 0) {
// // // //         return [{
// // // //           ...information,
// // // //           id: `tutor-${tutor?.tutor_id}`,
// // // //           day: "",
// // // //           time: "",
// // // //           is_available: false,
// // // //           availability_message: "No common schedule available.",
// // // //         }];
// // // //       }

// // // //       return slots.map((slot, index) => ({
// // // //         ...information,
// // // //         id: `${tutor?.tutor_id}-${slot?.day}-${slot?.time}-${index}`,
// // // //         day: slot?.day || "",
// // // //         time: slot?.time || "",
// // // //         is_available: slot?.is_available !== false,
// // // //         availability_message: slot?.availability_message || "",
// // // //         request_type: slot?.request_type || "",
// // // //         class_date: slot?.class_date || null,
// // // //       }));
// // // //     });
// // // //   }, [tutorsData]);

// // // //   // =====================================================
// // // //   // SEARCH FILTER
// // // //   // =====================================================

// // // //   const filteredTutors = useMemo(() => {
// // // //     const searchText = String(search || "")
// // // //       .trim()
// // // //       .toLowerCase();

// // // //     if (!searchText) return flattenedTutors;

// // // //     return flattenedTutors.filter((item) => {
// // // //       const basicMatch = [
// // // //         item?.tutor_name,
// // // //         item?.institute,
// // // //         item?.grade,
// // // //       ].some((value) =>
// // // //         String(value || "").toLowerCase().includes(searchText)
// // // //       );

// // // //       const teacherMatch = getPreviousTeachers(item).some(
// // // //         (teacher) =>
// // // //           [
// // // //             teacher?.teacher_name,
// // // //             teacher?.institute,
// // // //             teacher?.course_id,
// // // //             teacher?.study_year,
// // // //             teacher?.description,
// // // //           ].some((value) =>
// // // //             String(value || "").toLowerCase().includes(searchText)
// // // //           )
// // // //       );

// // // //       const languageMatch = getProgrammingLanguages(item).some(
// // // //         (language) =>
// // // //           String(language?.language_name || "")
// // // //             .toLowerCase()
// // // //             .includes(searchText)
// // // //       );

// // // //       return basicMatch || teacherMatch || languageMatch;
// // // //     });
// // // //   }, [flattenedTutors, search]);

// // // //   // =====================================================
// // // //   // RENDER PREVIOUS TEACHERS
// // // //   // =====================================================

// // // //   const renderPreviousTeachers = (item) => {
// // // //     const teachers = getPreviousTeachers(item);

// // // //     return (
// // // //       <View style={styles.extraSection}>
// // // //         <View style={styles.sectionHeading}>
// // // //           <Icon name="person-search" size={18} color={PRIMARY_COLOR} />
// // // //           <Text style={styles.sectionTitle}>
// // // //             Previously Studied Under
// // // //           </Text>
// // // //         </View>

// // // //         {teachers.length > 0 ? (
// // // //           teachers.map((teacher, index) => (
// // // //             <View
// // // //               key={`${teacher?.previous_teacher_id || index}-${index}`}
// // // //               style={styles.teacherItem}
// // // //             >
// // // //               <Icon name="school" size={17} color={PRIMARY_COLOR} />

// // // //               <View style={{ flex: 1, marginLeft: 9 }}>
// // // //                 <Text style={styles.teacherName}>
// // // //                   {teacher?.teacher_name || "Teacher unavailable"}
// // // //                 </Text>

// // // //                 {!!teacher?.institute && (
// // // //                   <Text style={styles.smallText}>
// // // //                     Institute: {teacher.institute}
// // // //                   </Text>
// // // //                 )}

// // // //                 {!!teacher?.course_id && (
// // // //                   <Text style={styles.smallText}>
// // // //                     Course ID: {teacher.course_id}
// // // //                   </Text>
// // // //                 )}

// // // //                 {!!teacher?.study_year && (
// // // //                   <Text style={styles.smallText}>
// // // //                     Study Year: {teacher.study_year}
// // // //                   </Text>
// // // //                 )}

// // // //                 {!!teacher?.description && (
// // // //                   <Text style={styles.smallText}>
// // // //                     {teacher.description}
// // // //                   </Text>
// // // //                 )}
// // // //               </View>
// // // //             </View>
// // // //           ))
// // // //         ) : (
// // // //           <Text style={styles.mutedText}>
// // // //             No previous teacher information provided.
// // // //           </Text>
// // // //         )}
// // // //       </View>
// // // //     );
// // // //   };

// // // //   // =====================================================
// // // //   // RENDER PROGRAMMING LANGUAGES
// // // //   // =====================================================

// // // //   const renderProgrammingLanguages = (item) => {
// // // //     const languages = getProgrammingLanguages(item);

// // // //     return (
// // // //       <View style={styles.extraSection}>
// // // //         <View style={styles.sectionHeading}>
// // // //           <Icon name="code" size={18} color={PRIMARY_COLOR} />
// // // //           <Text style={styles.sectionTitle}>
// // // //             Programming Languages
// // // //           </Text>
// // // //         </View>

// // // //         {languages.length > 0 ? (
// // // //           <View style={styles.chipContainer}>
// // // //             {languages.map((language, index) => (
// // // //               <View
// // // //                 key={`${language?.language_id || index}-${index}`}
// // // //                 style={styles.chip}
// // // //               >
// // // //                 <Text style={styles.chipText}>
// // // //                   {language?.language_name || "Unknown"}
// // // //                 </Text>
// // // //               </View>
// // // //             ))}
// // // //           </View>
// // // //         ) : (
// // // //           <Text style={styles.mutedText}>
// // // //             No programming languages provided.
// // // //           </Text>
// // // //         )}
// // // //       </View>
// // // //     );
// // // //   };

// // // //   // =====================================================
// // // //   // RENDER LAB STATUS
// // // //   // =====================================================

// // // //   const renderLabStatus = (item) => {
// // // //     const completed = item?.lab_completed === true;

// // // //     return (
// // // //       <View style={styles.extraSection}>
// // // //         <View style={styles.sectionHeading}>
// // // //           <Icon name="science" size={18} color={PRIMARY_COLOR} />
// // // //           <Text style={styles.sectionTitle}>Course Lab Status</Text>
// // // //         </View>

// // // //         <View
// // // //           style={[
// // // //             styles.labBadge,
// // // //             {
// // // //               backgroundColor: completed ? "#DCFCE7" : "#FEF3C7",
// // // //             },
// // // //           ]}
// // // //         >
// // // //           <Icon
// // // //             name={completed ? "check-circle" : "info-outline"}
// // // //             size={17}
// // // //             color={completed ? "#15803D" : "#B45309"}
// // // //           />

// // // //           <Text
// // // //             style={{
// // // //               marginLeft: 7,
// // // //               fontSize: 12,
// // // //               fontWeight: "700",
// // // //               color: completed ? "#15803D" : "#B45309",
// // // //             }}
// // // //           >
// // // //             {completed
// // // //               ? "Lab Attended / Completed"
// // // //               : "Lab Not Completed"}
// // // //           </Text>
// // // //         </View>
// // // //       </View>
// // // //     );
// // // //   };

// // // //   // =====================================================
// // // //   // RENDER SORT BUTTON
// // // //   // =====================================================

// // // //   const renderSortButton = (option) => {
// // // //     const active = sortBy === option.key;

// // // //     return (
// // // //       <TouchableOpacity
// // // //         key={option.key}
// // // //         style={[
// // // //           styles.sortButton,
// // // //           active && styles.sortButtonActive,
// // // //         ]}
// // // //         onPress={() => setSortBy(option.key)}
// // // //       >
// // // //         <Text
// // // //           style={[
// // // //             styles.sortButtonText,
// // // //             active && styles.sortButtonTextActive,
// // // //           ]}
// // // //         >
// // // //           {option.label}
// // // //         </Text>
// // // //       </TouchableOpacity>
// // // //     );
// // // //   };

// // // //   // =====================================================
// // // //   // RENDER TUTOR CARD
// // // //   // =====================================================

// // // //   const renderTutor = ({ item }) => {
// // // //     const unavailable = item?.is_available === false;
// // // //     const selected = isTutorSelected(item?.tutor_id);

// // // //     return (
// // // //       <View
// // // //         style={[
// // // //           styles.card,
// // // //           selected && styles.cardSelected,
// // // //         ]}
// // // //       >
// // // //         <View style={styles.cardHeader}>
// // // //           <View style={styles.avatar}>
// // // //             <Text style={styles.avatarText}>
// // // //               {item?.tutor_name
// // // //                 ? item.tutor_name.charAt(0).toUpperCase()
// // // //                 : "T"}
// // // //             </Text>
// // // //           </View>

// // // //           <View style={{ flex: 1, marginLeft: 12 }}>
// // // //             <Text style={styles.tutorName}>
// // // //               {item?.tutor_name || "Tutor"}
// // // //             </Text>

// // // //             <View style={styles.ratingRow}>
// // // //               <Icon name="star" size={16} color="#F59E0B" />
// // // //               <Text style={styles.ratingText}>
// // // //                 {getRating(item).toFixed(1)}
// // // //               </Text>
// // // //               <Text style={styles.mutedText}>
// // // //                 ({getReviewCount(item)} reviews)
// // // //               </Text>
// // // //             </View>
// // // //           </View>

// // // //           <Icon
// // // //             name={selected ? "check-circle" : "radio-button-unchecked"}
// // // //             size={25}
// // // //             color={selected ? PRIMARY_COLOR : "#CBD5E1"}
// // // //           />
// // // //         </View>

// // // //         <View style={styles.infoRow}>
// // // //           <Icon name="school" size={16} color="#64748B" />
// // // //           <Text style={styles.infoText}>
// // // //             {getInstitute(item)}
// // // //           </Text>
// // // //         </View>

// // // //         <View style={styles.infoRow}>
// // // //           <Icon name="grade" size={16} color="#64748B" />
// // // //           <Text style={styles.infoText}>
// // // //             Grade: {getGrade(item)}
// // // //           </Text>
// // // //         </View>

// // // //         <View style={styles.infoRow}>
// // // //           <Icon name="payments" size={16} color={PRIMARY_COLOR} />
// // // //           <Text style={styles.feeText}>
// // // //             Rs. {getHourlyRate(item)} / hour
// // // //           </Text>
// // // //         </View>

// // // //         <View style={styles.infoRow}>
// // // //           <Icon name="place" size={16} color="#64748B" />
// // // //           <Text style={styles.infoText}>
// // // //             {item?.location || "Location unavailable"}
// // // //           </Text>
// // // //         </View>

// // // //         <View style={styles.infoRow}>
// // // //           <Icon name="near-me" size={16} color="#64748B" />
// // // //           <Text style={styles.infoText}>
// // // //             {getDistance(item).toFixed(2)} km away
// // // //           </Text>
// // // //         </View>

// // // //         {renderLabStatus(item)}
// // // //         {renderPreviousTeachers(item)}
// // // //         {renderProgrammingLanguages(item)}

// // // //         <View
// // // //           style={[
// // // //             styles.slotCard,
// // // //             {
// // // //               backgroundColor: unavailable ? "#FFFBEB" : "#F0FDF4",
// // // //               borderColor: unavailable ? "#FDE68A" : "#BBF7D0",
// // // //             },
// // // //           ]}
// // // //         >
// // // //           <View style={styles.infoRow}>
// // // //             <Icon
// // // //               name={unavailable ? "cancel" : "check-circle"}
// // // //               size={18}
// // // //               color={unavailable ? "#B45309" : "#15803D"}
// // // //             />

// // // //             <Text
// // // //               style={{
// // // //                 fontSize: 13,
// // // //                 fontWeight: "700",
// // // //                 color: unavailable ? "#B45309" : "#15803D",
// // // //               }}
// // // //             >
// // // //               {unavailable ? "Slot Unavailable" : "Available Slot"}
// // // //             </Text>
// // // //           </View>

// // // //           <View style={styles.infoRow}>
// // // //             <Icon name="event" size={16} color="#475569" />
// // // //             <Text style={styles.infoText}>
// // // //               {item?.day || "Day unavailable"}
// // // //             </Text>
// // // //           </View>

// // // //           <View style={styles.infoRow}>
// // // //             <Icon name="schedule" size={16} color="#475569" />
// // // //             <Text style={styles.infoText}>
// // // //               {item?.time || "Time unavailable"}
// // // //             </Text>
// // // //           </View>

// // // //           {unavailable && (
// // // //             <Text style={styles.warningText}>
// // // //               {item?.availability_message ||
// // // //                 "Tutor unavailable for this slot."}
// // // //             </Text>
// // // //           )}
// // // //         </View>

// // // //         <TouchableOpacity
// // // //           style={[
// // // //             styles.mainButton,
// // // //             selected && { backgroundColor: "#15803D" },
// // // //             unavailable && { opacity: 0.5 },
// // // //           ]}
// // // //           disabled={unavailable}
// // // //           onPress={() => toggleTutorSelection(item)}
// // // //         >
// // // //           <Icon
// // // //             name={selected ? "check-circle" : "add-circle-outline"}
// // // //             size={19}
// // // //             color="#FFFFFF"
// // // //           />

// // // //           <Text style={styles.mainButtonText}>
// // // //             {selected ? "Tutor Selected" : "Select Tutor"}
// // // //           </Text>
// // // //         </TouchableOpacity>
// // // //       </View>
// // // //     );
// // // //   };

// // // //   // =====================================================
// // // //   // MAIN UI
// // // //   // =====================================================

// // // //   return (
// // // //     <SafeAreaView style={styles.container}>
// // // //       <StatusBar
// // // //         barStyle="dark-content"
// // // //         backgroundColor="#F8FAFC"
// // // //       />

// // // //       {/* HEADER */}

// // // //       <View style={styles.topBar}>
// // // //         <TouchableOpacity
// // // //           style={styles.backButton}
// // // //           onPress={() => navigation.goBack()}
// // // //         >
// // // //           <Icon name="arrow-back" size={22} color="#0F172A" />
// // // //         </TouchableOpacity>

// // // //         <View style={{ flex: 1, alignItems: "center" }}>
// // // //           <Text style={styles.headerSubtitle}>
// // // //             TUTOR DISCOVERY
// // // //           </Text>

// // // //           <Text style={styles.headerTitle} numberOfLines={1}>
// // // //             {courseName || "Available Tutors"}
// // // //           </Text>
// // // //         </View>

// // // //         <View style={{ width: 40 }} />
// // // //       </View>

// // // //       {/* SEARCH */}

// // // //       <View style={styles.searchContainer}>
// // // //         <Icon name="search" size={20} color="#94A3B8" />

// // // //         <TextInput
// // // //           placeholder="Search tutor, teacher, institute..."
// // // //           placeholderTextColor="#94A3B8"
// // // //           value={search}
// // // //           onChangeText={setSearch}
// // // //           style={styles.searchInput}
// // // //         />

// // // //         {search.length > 0 && (
// // // //           <TouchableOpacity onPress={() => setSearch("")}>
// // // //             <Icon name="close" size={19} color="#94A3B8" />
// // // //           </TouchableOpacity>
// // // //         )}
// // // //       </View>

// // // //       {/* SORT */}

// // // //       <View style={styles.sortSection}>
// // // //         <Text style={styles.sortLabel}>Sort by:</Text>

// // // //         <View style={styles.sortRow}>
// // // //           {SORT_OPTIONS.map(renderSortButton)}
// // // //         </View>
// // // //       </View>

// // // //       {/* SELECTED TUTORS */}

// // // //       {selectedTutors.length > 0 && (
// // // //         <View style={styles.selectionBar}>
// // // //           <View style={{ flex: 1 }}>
// // // //             <Text style={styles.selectionTitle}>
// // // //               {selectedTutors.length} Tutor(s) Selected
// // // //             </Text>

// // // //             <Text style={styles.mutedText}>
// // // //               Individual schedules selected
// // // //             </Text>
// // // //           </View>

// // // //           <TouchableOpacity
// // // //             style={styles.clearButton}
// // // //             onPress={clearSelectedTutors}
// // // //           >
// // // //             <Icon name="delete-outline" size={19} color="#64748B" />
// // // //           </TouchableOpacity>

// // // //           <TouchableOpacity
// // // //             style={styles.continueButton}
// // // //             onPress={openRequestModal}
// // // //           >
// // // //             <Text style={styles.continueText}>Continue</Text>
// // // //             <Icon name="arrow-forward" size={17} color="#FFFFFF" />
// // // //           </TouchableOpacity>
// // // //         </View>
// // // //       )}


// // // //       {/* TUTOR LIST */}

// // // //       {loading ? (
// // // //         <View style={styles.centerContainer}>
// // // //           <ActivityIndicator
// // // //             size="large"
// // // //             color={PRIMARY_COLOR}
// // // //           />
// // // //           <Text style={styles.mutedText}>
// // // //             Finding tutors nearby...
// // // //           </Text>
// // // //         </View>
// // // //       ) : (
// // // //         <FlatList
// // // //           data={filteredTutors}
// // // //           keyExtractor={(item) => String(item.id)}
// // // //           renderItem={renderTutor}
// // // //           extraData={selectedTutors}
// // // //           showsVerticalScrollIndicator={false}
// // // //           keyboardShouldPersistTaps="handled"
// // // //           contentContainerStyle={styles.listContent}
// // // //           ListEmptyComponent={
// // // //             <View style={styles.emptyContainer}>
// // // //               <Icon name="search-off" size={42} color="#94A3B8" />
// // // //               <Text style={styles.emptyTitle}>
// // // //                 No Tutors Available
// // // //               </Text>
// // // //               <Text style={styles.mutedText}>
// // // //                 Try changing your search or sort option.
// // // //               </Text>
// // // //             </View>
// // // //           }
// // // //         />
// // // //       )}

// // // //       {/* ================================================= */}
// // // //       {/* REQUEST MODAL */}
// // // //       {/* ================================================= */}

// // // //       <Modal
// // // //         visible={requestModal}
// // // //         transparent
// // // //         animationType="slide"
// // // //         onRequestClose={closeRequestModal}
// // // //       >
// // // //         <View style={styles.modalOverlay}>
// // // //           <View style={styles.modalCard}>
// // // //             <View style={styles.modalHeader}>
// // // //               <View>
// // // //                 <Text style={styles.modalTitle}>
// // // //                   Class Request
// // // //                 </Text>
// // // //                 <Text style={styles.mutedText}>
// // // //                   {selectedTutors.length} tutor(s) selected
// // // //                 </Text>
// // // //               </View>

// // // //               <TouchableOpacity
// // // //                 onPress={closeRequestModal}
// // // //                 disabled={requestLoading}
// // // //               >
// // // //                 <Icon name="close" size={23} color="#64748B" />
// // // //               </TouchableOpacity>
// // // //             </View>

// // // //             <ScrollView
// // // //               contentContainerStyle={styles.modalBody}
// // // //               showsVerticalScrollIndicator={false}
// // // //               keyboardShouldPersistTaps="handled"
// // // //             >
              
// // // //             {/* SELECTED TUTORS */}

// // // //             <Text style={styles.fieldLabel}>
// // // //               Selected Tutors & Individual Schedules
// // // //             </Text>

// // // //             {selectedTutors.map((tutor, index) => (
// // // //               <View
// // // //                 key={`${tutor.tutor_id}-${index}`}
// // // //                 style={styles.selectedTutorRow}
// // // //               >
// // // //                 <View style={{ flex: 1 }}>
// // // //                   <Text style={styles.teacherName}>
// // // //                     {index + 1}. {tutor.tutor_name}
// // // //                   </Text>

// // // //                   <Text style={styles.mutedText}>
// // // //                     {tutor.institute || "Institute unavailable"}
// // // //                   </Text>

// // // //                   <View style={{ marginTop: 6 }}>
// // // //                     <Text style={styles.infoText}>
// // // //                       Day: {tutor.day}
// // // //                     </Text>

// // // //                     <Text style={styles.infoText}>
// // // //                       Time: {tutor.time}
// // // //                     </Text>
// // // //                   </View>
// // // //                 </View>

// // // //                 <TouchableOpacity
// // // //                   disabled={requestLoading}
// // // //                   onPress={() => toggleTutorSelection(tutor)}
// // // //                 >
// // // //                   <Icon name="close" size={20} color="#64748B" />
// // // //                 </TouchableOpacity>
// // // //               </View>
// // // //             ))}

// // // //             {/* INDIVIDUAL SCHEDULE NOTICE */}

// // // //             <View style={styles.summaryCard}>
// // // //               <Text style={styles.fieldLabel}>
// // // //                 Request Queue
// // // //               </Text>

// // // //               <Text style={styles.infoText}>
// // // //                 Total selected tutors: {selectedTutors.length}
// // // //               </Text>

// // // //               <Text style={styles.infoText}>
// // // //                 First tutor: {selectedTutors[0]?.tutor_name || "N/A"}
// // // //               </Text>

// // // //               <Text style={styles.infoText}>
// // // //                 Each tutor receives their own selected day and time.
// // // //               </Text>
// // // //             </View>

// // // //             <View style={styles.notice}>
// // // //               <Icon
// // // //                 name="info-outline"
// // // //                 size={19}
// // // //                 color={PRIMARY_COLOR}
// // // //               />

// // // //               <Text style={styles.noticeText}>
// // // //                 The first selected tutor receives your request first.
// // // //                 If they reject or do not accept within 2 minutes,
// // // //                 the request moves to the next selected tutor.
// // // //                 Each tutor keeps their own selected schedule.
// // // //               </Text>
// // // //             </View>


// // // //               {/* SLOT */}

// // // //               <View style={styles.summaryCard}>
// // // //                 <Text style={styles.fieldLabel}>
// // // //                   Selected Schedule
// // // //                 </Text>

// // // //                 <Text style={styles.infoText}>
// // // //                   Day: {selectedRequestDay}
// // // //                 </Text>

// // // //                 <Text style={styles.infoText}>
// // // //                   Time: {selectedRequestTime}
// // // //                 </Text>
// // // //               </View>

// // // //               <View style={styles.notice}>
// // // //                 <Icon name="info-outline" size={19} color={PRIMARY_COLOR} />

// // // //                 <Text style={styles.noticeText}>
// // // //                   The first selected tutor receives your request first.
// // // //                   If they do not accept within 2 minutes, the request
// // // //                   moves to the next selected tutor.
// // // //                 </Text>
// // // //               </View>

// // // //               {/* LEARNING MODE */}

// // // //               {/* <Text style={styles.fieldLabel}>
// // // //                 Learning Mode
// // // //               </Text>

// // // //               <View style={styles.segmentedControl}>
// // // //                 {["FullTime", "SpecificTime"].map((mode) => (
// // // //                   <TouchableOpacity
// // // //                     key={mode}
// // // //                     disabled={requestLoading}
// // // //                     style={[
// // // //                       styles.segmentButton,
// // // //                       learningMode === mode &&
// // // //                         styles.segmentButtonActive,
// // // //                     ]}
// // // //                     onPress={() => setLearningMode(mode)}
// // // //                   >
// // // //                     <Text
// // // //                       style={[
// // // //                         styles.segmentText,
// // // //                         learningMode === mode &&
// // // //                           styles.segmentTextActive,
// // // //                       ]}
// // // //                     >
// // // //                       {mode === "FullTime"
// // // //                         ? "Full Time"
// // // //                         : "Specific Time"}
// // // //                     </Text>
// // // //                   </TouchableOpacity>
// // // //                 ))}
// // // //               </View>

// // // //               {learningMode === "SpecificTime" && (
// // // //                 <View style={styles.durationSection}>
// // // //                   <Text style={styles.fieldLabel}>
// // // //                     Learning Duration
// // // //                   </Text>

// // // //                   <TextInput
// // // //                     style={styles.textInput}
// // // //                     placeholder="Enter duration e.g. 4"
// // // //                     placeholderTextColor="#94A3B8"
// // // //                     keyboardType="numeric"
// // // //                     value={learningDuration}
// // // //                     onChangeText={setLearningDuration}
// // // //                     editable={!requestLoading}
// // // //                   />

// // // //                   <Text style={styles.fieldLabel}>
// // // //                     Duration Unit
// // // //                   </Text>

// // // //                   <View style={styles.chipContainer}>
// // // //                     {DURATION_UNITS.map((unit) => (
// // // //                       <TouchableOpacity
// // // //                         key={unit}
// // // //                         disabled={requestLoading}
// // // //                         style={[
// // // //                           styles.chip,
// // // //                           learningDurationUnit === unit &&
// // // //                             styles.chipActive,
// // // //                         ]}
// // // //                         onPress={() =>
// // // //                           setLearningDurationUnit(unit)
// // // //                         }
// // // //                       >
// // // //                         <Text
// // // //                           style={[
// // // //                             styles.chipText,
// // // //                             learningDurationUnit === unit &&
// // // //                               styles.chipTextActive,
// // // //                           ]}
// // // //                         >
// // // //                           {unit}
// // // //                         </Text>
// // // //                       </TouchableOpacity>
// // // //                     ))}
// // // //                   </View>
// // // //                 </View>
// // // //               )} */}

// // // //               <Text style={styles.fieldLabel}>Enrolled course plan</Text>
// // // //               <Text style={styles.helperText}>
// // // //                 {planType === "Accelerated" ? "Fast track" : "Normal"}: {params.planWeeks} weeks · {params.planClassesPerWeek} class(es) per week · 16 classes total.
// // // //                 The saved plan will be used for this request. Matching weekly availability is required.
// // // //               </Text>

// // // //               {/* SUBMIT */}

// // // //               <TouchableOpacity
// // // //                 style={[
// // // //                   styles.submitButton,
// // // //                   requestLoading && { opacity: 0.6 },
// // // //                 ]}
// // // //                 disabled={requestLoading}
// // // //                 onPress={sendRequest}
// // // //               >
// // // //                 {requestLoading ? (
// // // //                   <ActivityIndicator color="#FFFFFF" />
// // // //                 ) : (
// // // //                   <>
// // // //                     <Icon
// // // //                       name="send"
// // // //                       size={18}
// // // //                       color="#FFFFFF"
// // // //                     />
// // // //                     <Text style={styles.submitButtonText}>
// // // //                       Send Request to {selectedTutors.length} Tutor(s)
// // // //                     </Text>
// // // //                   </>
// // // //                 )}
// // // //               </TouchableOpacity>

// // // //               <TouchableOpacity
// // // //                 style={styles.cancelButton}
// // // //                 disabled={requestLoading}
// // // //                 onPress={closeRequestModal}
// // // //               >
// // // //                 <Text style={styles.cancelButtonText}>
// // // //                   Cancel
// // // //                 </Text>
// // // //               </TouchableOpacity>
// // // //             </ScrollView>
// // // //           </View>
// // // //         </View>
// // // //       </Modal>
// // // //     </SafeAreaView>
// // // //   );
// // // // };

// // // // // =====================================================
// // // // // STYLES
// // // // // =====================================================

// // // // const styles = StyleSheet.create({
// // // //   container: {
// // // //     flex: 1,
// // // //     backgroundColor: "#F8FAFC",
// // // //   },

// // // //   topBar: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     justifyContent: "space-between",
// // // //     paddingHorizontal: 16,
// // // //     paddingVertical: 12,
// // // //     backgroundColor: "#FFFFFF",
// // // //     borderBottomWidth: 1,
// // // //     borderBottomColor: "#F1F5F9",
// // // //   },

// // // //   backButton: {
// // // //     width: 40,
// // // //     height: 40,
// // // //     borderRadius: 20,
// // // //     backgroundColor: "#F1F5F9",
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //   },

// // // //   headerSubtitle: {
// // // //     fontSize: 11,
// // // //     color: "#64748B",
// // // //     fontWeight: "600",
// // // //   },

// // // //   headerTitle: {
// // // //     fontSize: 16,
// // // //     color: "#0F172A",
// // // //     fontWeight: "700",
// // // //     marginTop: 3,
// // // //   },

// // // //   searchContainer: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     backgroundColor: "#FFFFFF",
// // // //     borderRadius: 12,
// // // //     marginHorizontal: 16,
// // // //     marginTop: 12,
// // // //     marginBottom: 8,
// // // //     paddingHorizontal: 14,
// // // //     height: 46,
// // // //     borderWidth: 1,
// // // //     borderColor: "#E2E8F0",
// // // //   },

// // // //   searchInput: {
// // // //     flex: 1,
// // // //     marginLeft: 10,
// // // //     fontSize: 14,
// // // //     color: "#0F172A",
// // // //   },

// // // //   sortSection: {
// // // //     paddingHorizontal: 13,
// // // //     paddingBottom: 12,
// // // //   },

// // // //   sortLabel: {
// // // //     fontSize: 13,
// // // //     fontWeight: "700",
// // // //     color: "#334155",
// // // //     marginBottom: 8,
// // // //   },

// // // //   sortRow: {
// // // //     flexDirection: "row",
// // // //     justifyContent: "space-between",
// // // //   },

// // // //   sortButton: {
// // // //     flex: 1,
// // // //     marginHorizontal: 3,
// // // //     height: 37,
// // // //     borderRadius: 20,
// // // //     borderWidth: 1,
// // // //     borderColor: "#CBD5E1",
// // // //     backgroundColor: "#F1F5F9",
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //   },

// // // //   sortButtonActive: {
// // // //     backgroundColor: PRIMARY_COLOR,
// // // //     borderColor: PRIMARY_COLOR,
// // // //   },

// // // //   sortButtonText: {
// // // //     color: "#475569",
// // // //     fontSize: 11,
// // // //     fontWeight: "600",
// // // //   },

// // // //   sortButtonTextActive: {
// // // //     color: "#FFFFFF",
// // // //   },

// // // //   selectionBar: {
// // // //     marginHorizontal: 16,
// // // //     marginBottom: 10,
// // // //     padding: 10,
// // // //     backgroundColor: "#FFFFFF",
// // // //     borderWidth: 1,
// // // //     borderColor: "#D1FAE5",
// // // //     borderRadius: 12,
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //   },

// // // //   selectionTitle: {
// // // //     color: "#0F172A",
// // // //     fontWeight: "700",
// // // //     fontSize: 13,
// // // //   },

// // // //   clearButton: {
// // // //     width: 36,
// // // //     height: 36,
// // // //     backgroundColor: "#F1F5F9",
// // // //     borderRadius: 18,
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //     marginHorizontal: 5,
// // // //   },

// // // //   continueButton: {
// // // //     flexDirection: "row",
// // // //     backgroundColor: PRIMARY_COLOR,
// // // //     height: 36,
// // // //     paddingHorizontal: 11,
// // // //     borderRadius: 9,
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //   },

// // // //   continueText: {
// // // //     color: "#FFFFFF",
// // // //     fontSize: 12,
// // // //     fontWeight: "700",
// // // //     marginRight: 5,
// // // //   },

// // // //   centerContainer: {
// // // //     flex: 1,
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //     gap: 12,
// // // //   },

// // // //   listContent: {
// // // //     paddingHorizontal: 16,
// // // //     paddingBottom: 40,
// // // //   },

// // // //   card: {
// // // //     backgroundColor: "#FFFFFF",
// // // //     borderRadius: 16,
// // // //     padding: 15,
// // // //     marginBottom: 15,
// // // //     borderWidth: 1,
// // // //     borderColor: "#E2E8F0",
// // // //     elevation: 2,
// // // //   },

// // // //   cardSelected: {
// // // //     borderColor: PRIMARY_COLOR,
// // // //     borderWidth: 2,
// // // //   },

// // // //   cardHeader: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //   },

// // // //   avatar: {
// // // //     width: 44,
// // // //     height: 44,
// // // //     borderRadius: 22,
// // // //     backgroundColor: "#E0F2FE",
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //   },

// // // //   avatarText: {
// // // //     fontSize: 18,
// // // //     fontWeight: "700",
// // // //     color: PRIMARY_COLOR,
// // // //   },

// // // //   tutorName: {
// // // //     fontSize: 16,
// // // //     fontWeight: "700",
// // // //     color: "#0F172A",
// // // //   },

// // // //   ratingRow: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     marginTop: 3,
// // // //     gap: 4,
// // // //   },

// // // //   ratingText: {
// // // //     fontSize: 13,
// // // //     fontWeight: "700",
// // // //     color: "#0F172A",
// // // //   },

// // // //   infoRow: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     marginTop: 9,
// // // //   },

// // // //   infoText: {
// // // //     fontSize: 12,
// // // //     color: "#475569",
// // // //     marginLeft: 7,
// // // //     flex: 1,
// // // //   },

// // // //   feeText: {
// // // //     color: PRIMARY_COLOR,
// // // //     fontSize: 13,
// // // //     fontWeight: "700",
// // // //     marginLeft: 7,
// // // //   },

// // // //   extraSection: {
// // // //     marginTop: 12,
// // // //     padding: 11,
// // // //     backgroundColor: "#F8FAFC",
// // // //     borderRadius: 11,
// // // //     borderWidth: 1,
// // // //     borderColor: "#E2E8F0",
// // // //   },

// // // //   sectionHeading: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     marginBottom: 8,
// // // //   },

// // // //   sectionTitle: {
// // // //     fontSize: 13,
// // // //     fontWeight: "700",
// // // //     color: "#334155",
// // // //     marginLeft: 7,
// // // //   },

// // // //   teacherItem: {
// // // //     flexDirection: "row",
// // // //     alignItems: "flex-start",
// // // //     borderTopWidth: 1,
// // // //     borderTopColor: "#E2E8F0",
// // // //     paddingVertical: 8,
// // // //   },

// // // //   teacherName: {
// // // //     fontSize: 13,
// // // //     color: "#0F172A",
// // // //     fontWeight: "700",
// // // //   },

// // // //   smallText: {
// // // //     fontSize: 11,
// // // //     color: "#64748B",
// // // //     marginTop: 3,
// // // //   },

// // // //   mutedText: {
// // // //     fontSize: 11,
// // // //     color: "#64748B",
// // // //     marginTop: 3,
// // // //   },

// // // //   chipContainer: {
// // // //     flexDirection: "row",
// // // //     flexWrap: "wrap",
// // // //     gap: 7,
// // // //   },

// // // //   chip: {
// // // //     backgroundColor: "#E0F2FE",
// // // //     paddingHorizontal: 10,
// // // //     paddingVertical: 7,
// // // //     borderRadius: 8,
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //     borderWidth: 1,
// // // //     borderColor: "#BAE6FD",
// // // //   },

// // // //   chipActive: {
// // // //     backgroundColor: "#E8F5F2",
// // // //     borderColor: PRIMARY_COLOR,
// // // //   },

// // // //   chipText: {
// // // //     color: "#075985",
// // // //     fontSize: 12,
// // // //     fontWeight: "600",
// // // //   },

// // // //   chipTextActive: {
// // // //     color: PRIMARY_COLOR,
// // // //   },

// // // //   labBadge: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     padding: 9,
// // // //     borderRadius: 8,
// // // //   },

// // // //   slotCard: {
// // // //     marginTop: 12,
// // // //     padding: 12,
// // // //     borderWidth: 1,
// // // //     borderRadius: 11,
// // // //   },

// // // //   warningText: {
// // // //     color: "#B45309",
// // // //     fontSize: 11,
// // // //     marginTop: 8,
// // // //   },

// // // //   mainButton: {
// // // //     backgroundColor: PRIMARY_COLOR,
// // // //     height: 44,
// // // //     borderRadius: 10,
// // // //     flexDirection: "row",
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //     marginTop: 13,
// // // //   },

// // // //   mainButtonText: {
// // // //     color: "#FFFFFF",
// // // //     fontWeight: "700",
// // // //     fontSize: 13,
// // // //     marginLeft: 7,
// // // //   },

// // // //   emptyContainer: {
// // // //     alignItems: "center",
// // // //     paddingVertical: 50,
// // // //   },

// // // //   emptyTitle: {
// // // //     fontSize: 16,
// // // //     fontWeight: "700",
// // // //     color: "#0F172A",
// // // //     marginTop: 12,
// // // //   },

// // // //   modalOverlay: {
// // // //     flex: 1,
// // // //     backgroundColor: "rgba(15,23,42,0.55)",
// // // //     justifyContent: "center",
// // // //     padding: 16,
// // // //   },

// // // //   modalCard: {
// // // //     backgroundColor: "#FFFFFF",
// // // //     borderRadius: 18,
// // // //     maxHeight: "92%",
// // // //     overflow: "hidden",
// // // //   },

// // // //   modalHeader: {
// // // //     flexDirection: "row",
// // // //     justifyContent: "space-between",
// // // //     alignItems: "center",
// // // //     padding: 17,
// // // //     borderBottomWidth: 1,
// // // //     borderBottomColor: "#E2E8F0",
// // // //   },

// // // //   modalTitle: {
// // // //     fontSize: 18,
// // // //     fontWeight: "700",
// // // //     color: "#0F172A",
// // // //   },

// // // //   modalBody: {
// // // //     padding: 17,
// // // //     paddingBottom: 25,
// // // //   },

// // // //   selectedTutorRow: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     padding: 11,
// // // //     borderWidth: 1,
// // // //     borderColor: "#E2E8F0",
// // // //     borderRadius: 9,
// // // //     backgroundColor: "#F8FAFC",
// // // //     marginBottom: 7,
// // // //   },

// // // //   summaryCard: {
// // // //     padding: 12,
// // // //     borderRadius: 10,
// // // //     backgroundColor: "#F8FAFC",
// // // //     borderWidth: 1,
// // // //     borderColor: "#E2E8F0",
// // // //     marginVertical: 12,
// // // //   },

// // // //   fieldLabel: {
// // // //     fontSize: 13,
// // // //     color: "#334155",
// // // //     fontWeight: "700",
// // // //     marginTop: 12,
// // // //     marginBottom: 8,
// // // //   },

// // // //   notice: {
// // // //     flexDirection: "row",
// // // //     alignItems: "flex-start",
// // // //     padding: 11,
// // // //     borderRadius: 9,
// // // //     backgroundColor: "#F0FDFA",
// // // //     borderWidth: 1,
// // // //     borderColor: "#CCFBF1",
// // // //     marginVertical: 12,
// // // //   },

// // // //   noticeText: {
// // // //     flex: 1,
// // // //     marginLeft: 8,
// // // //     fontSize: 12,
// // // //     lineHeight: 18,
// // // //     color: "#115E59",
// // // //   },

// // // //   successNotice: {
// // // //     flexDirection: "row",
// // // //     alignItems: "flex-start",
// // // //     backgroundColor: "#DCFCE7",
// // // //     padding: 11,
// // // //     borderRadius: 9,
// // // //     marginBottom: 12,
// // // //   },

// // // //   successNoticeText: {
// // // //     flex: 1,
// // // //     marginLeft: 8,
// // // //     fontSize: 12,
// // // //     color: "#166534",
// // // //     lineHeight: 17,
// // // //   },

// // // //   helperText: {
// // // //     fontSize: 11,
// // // //     color: "#64748B",
// // // //     lineHeight: 17,
// // // //     marginBottom: 10,
// // // //   },

// // // //   segmentedControl: {
// // // //     flexDirection: "row",
// // // //     backgroundColor: "#F1F5F9",
// // // //     borderRadius: 10,
// // // //     padding: 3,
// // // //     marginVertical: 9,
// // // //   },

// // // //   segmentButton: {
// // // //     flex: 1,
// // // //     paddingVertical: 11,
// // // //     alignItems: "center",
// // // //     borderRadius: 8,
// // // //   },

// // // //   segmentButtonActive: {
// // // //     backgroundColor: "#FFFFFF",
// // // //     elevation: 2,
// // // //   },

// // // //   segmentText: {
// // // //     color: "#64748B",
// // // //     fontSize: 13,
// // // //     fontWeight: "600",
// // // //   },

// // // //   segmentTextActive: {
// // // //     color: PRIMARY_COLOR,
// // // //     fontWeight: "700",
// // // //   },

// // // //   durationSection: {
// // // //     marginTop: 5,
// // // //     marginBottom: 12,
// // // //   },

// // // //   textInput: {
// // // //     height: 45,
// // // //     borderWidth: 1,
// // // //     borderColor: "#CBD5E1",
// // // //     borderRadius: 9,
// // // //     paddingHorizontal: 12,
// // // //     fontSize: 14,
// // // //     color: "#0F172A",
// // // //     marginBottom: 10,
// // // //     backgroundColor: "#FFFFFF",
// // // //   },

// // // //   submitButton: {
// // // //     backgroundColor: PRIMARY_COLOR,
// // // //     minHeight: 47,
// // // //     borderRadius: 10,
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //     marginTop: 16,
// // // //     gap: 8,
// // // //   },

// // // //   submitButtonText: {
// // // //     color: "#FFFFFF",
// // // //     fontWeight: "700",
// // // //     fontSize: 13,
// // // //   },

// // // //   cancelButton: {
// // // //     height: 43,
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //     marginTop: 5,
// // // //   },

// // // //   cancelButtonText: {
// // // //     fontSize: 14,
// // // //     fontWeight: "600",
// // // //     color: "#64748B",
// // // //   },
// // // // });

// // // // export default StudentFindTutor;

















































// // // // // import React, { useEffect, useMemo, useState } from "react";
// // // // // import {
// // // // //   View,
// // // // //   Text,
// // // // //   StyleSheet,
// // // // //   SafeAreaView,
// // // // //   TextInput,
// // // // //   FlatList,
// // // // //   TouchableOpacity,
// // // // //   ActivityIndicator,
// // // // //   Alert,
// // // // //   Modal,
// // // // //   ScrollView,
// // // // //   StatusBar,
// // // // //   Platform,
// // // // // } from "react-native";

// // // // // import Icon from "react-native-vector-icons/MaterialIcons";
// // // // // import AsyncStorage from "@react-native-async-storage/async-storage";

// // // // // import colors from "../utils/colors";
// // // // // import { BASE_URL } from "../../config/api";

// // // // // const PRIMARY_COLOR = colors?.primary || "#1E8E7E";

// // // // // const DURATION_UNITS = ["Days", "Weeks", "Months"];

// // // // // const SORT_OPTIONS = [
// // // // //   { key: "institute", label: "Institute" },
// // // // //   { key: "feedback", label: "Feedback" },
// // // // //   { key: "grade", label: "Grade" },
// // // // //   { key: "fee", label: "Fee" },
// // // // // ];

// // // // // const StudentFindTutor = ({ navigation, route }) => {
// // // // //   const params = route?.params || {};

// // // // //   const {
// // // // //     courseId,
// // // // //     courseName,
// // // // //     userLat,
// // // // //     userLng,
// // // // //   } = params;

// // // // //   // Admin's original course settings, if supplied by previous screen.
// // // // //   const standardDurationWeeks = Number(
// // // // //     params.standardDurationWeeks ??
// // // // //     params.standard_duration_weeks ??
// // // // //     0
// // // // //   );

// // // // //   const standardClassesPerWeek = Number(
// // // // //     params.standardClassesPerWeek ??
// // // // //     params.standard_classes_per_week ??
// // // // //     0
// // // // //   );

// // // // //   const hasStandardPlan =
// // // // //     Number.isInteger(standardDurationWeeks) &&
// // // // //     standardDurationWeeks > 0 &&
// // // // //     Number.isInteger(standardClassesPerWeek) &&
// // // // //     standardClassesPerWeek > 0;

// // // // //   const originalTotalClasses = hasStandardPlan
// // // // //     ? standardDurationWeeks * standardClassesPerWeek
// // // // //     : null;

// // // // //   // =====================================================
// // // // //   // STATES
// // // // //   // =====================================================

// // // // //   const [tutorsData, setTutorsData] = useState([]);
// // // // //   const [loading, setLoading] = useState(true);
// // // // //   const [search, setSearch] = useState("");
// // // // //   const [sortBy, setSortBy] = useState("feedback");

// // // // //   const [selectedTutors, setSelectedTutors] = useState([]);
// // // // //   const [selectedRequestDay, setSelectedRequestDay] = useState("");
// // // // //   const [selectedRequestTime, setSelectedRequestTime] = useState("");

// // // // //   const [requestModal, setRequestModal] = useState(false);
// // // // //   const [requestLoading, setRequestLoading] = useState(false);

// // // // //   const [learningMode, setLearningMode] = useState("FullTime");
// // // // //   const [learningDuration, setLearningDuration] = useState("");
// // // // //   const [learningDurationUnit, setLearningDurationUnit] =
// // // // //     useState("Weeks");

// // // // //   const [planType, setPlanType] = useState("Normal");
// // // // //   const [requestedDurationWeeks, setRequestedDurationWeeks] =
// // // // //     useState("");
// // // // //   const [requestedClassesPerWeek, setRequestedClassesPerWeek] =
// // // // //     useState("");
// // // // //   const [planStartDate, setPlanStartDate] = useState("");

// // // // //   // =====================================================
// // // // //   // FETCH VISITING TUTORS
// // // // //   // =====================================================

// // // // //   useEffect(() => {
// // // // //     fetchTutors(sortBy);
// // // // //     // eslint-disable-next-line react-hooks/exhaustive-deps
// // // // //   }, [sortBy, courseId, userLat, userLng]);

// // // // //   const fetchTutors = async (selectedSort = "feedback") => {
// // // // //     try {
// // // // //       setLoading(true);

// // // // //       if (!courseId || userLat == null || userLng == null) {
// // // // //         setTutorsData([]);
// // // // //         Alert.alert(
// // // // //           "Missing Information",
// // // // //           "Course or student location is missing."
// // // // //         );
// // // // //         return;
// // // // //       }

// // // // //       const latitude = Number(userLat);
// // // // //       const longitude = Number(userLng);

// // // // //       if (
// // // // //         !Number.isFinite(latitude) ||
// // // // //         !Number.isFinite(longitude) ||
// // // // //         latitude < -90 ||
// // // // //         latitude > 90 ||
// // // // //         longitude < -180 ||
// // // // //         longitude > 180
// // // // //       ) {
// // // // //         setTutorsData([]);
// // // // //         Alert.alert(
// // // // //           "Invalid Location",
// // // // //           "Please provide a valid student location."
// // // // //         );
// // // // //         return;
// // // // //       }

// // // // //       const token = await AsyncStorage.getItem("token");

// // // // //       if (!token) {
// // // // //         setTutorsData([]);
// // // // //         Alert.alert(
// // // // //           "Authentication Error",
// // // // //           "Your session has expired. Please login again."
// // // // //         );
// // // // //         return;
// // // // //       }

// // // // //       const url =
// // // // //         `${BASE_URL}/Student/search-by-time-location-visiting-tutor` +
// // // // //         `?userLat=${encodeURIComponent(latitude)}` +
// // // // //         `&userLng=${encodeURIComponent(longitude)}` +
// // // // //         `&courseId=${encodeURIComponent(courseId)}` +
// // // // //         `&sortBy=${encodeURIComponent(selectedSort)}`;

// // // // //       console.log("SEARCH VISITING TUTORS:", url);

// // // // //       const response = await fetch(url, {
// // // // //         method: "GET",
// // // // //         headers: {
// // // // //           Accept: "application/json",
// // // // //           Authorization: `Bearer ${token}`,
// // // // //         },
// // // // //       });

// // // // //       const responseText = await response.text();

// // // // //       let data = {};

// // // // //       try {
// // // // //         data = responseText ? JSON.parse(responseText) : {};
// // // // //       } catch {
// // // // //         data = { message: responseText };
// // // // //       }

// // // // //       console.log("SEARCH STATUS:", response.status);
// // // // //       console.log("SEARCH RESPONSE:", data);

// // // // //       if (!response.ok) {
// // // // //         setTutorsData([]);
// // // // //         Alert.alert(
// // // // //           "Search Failed",
// // // // //           data?.message || "Unable to find available tutors."
// // // // //         );
// // // // //         return;
// // // // //       }

// // // // //       setTutorsData(
// // // // //         Array.isArray(data?.tutors) ? data.tutors : []
// // // // //       );
// // // // //     } catch (error) {
// // // // //       console.log("FETCH TUTORS ERROR:", error);
// // // // //       setTutorsData([]);

// // // // //       Alert.alert(
// // // // //         "Connection Error",
// // // // //         "Unable to connect to the server. Please try again."
// // // // //       );
// // // // //     } finally {
// // // // //       setLoading(false);
// // // // //     }
// // // // //   };

// // // // //   // =====================================================
// // // // //   // HELPERS
// // // // //   // =====================================================

// // // // //   const getInstitute = (item) =>
// // // // //     item?.institute || "Institute unavailable";

// // // // //   const getGrade = (item) => item?.grade || "N/A";

// // // // //   const getHourlyRate = (item) => {
// // // // //     const value = Number(item?.hourly_rate ?? 0);
// // // // //     return Number.isFinite(value) ? value : 0;
// // // // //   };

// // // // //   const getRating = (item) => {
// // // // //     const value = Number(item?.average_rating ?? 0);
// // // // //     return Number.isFinite(value) ? value : 0;
// // // // //   };

// // // // //   const getReviewCount = (item) => {
// // // // //     const value = Number(item?.total_reviews ?? 0);
// // // // //     return Number.isFinite(value) ? value : 0;
// // // // //   };

// // // // //   const getDistance = (item) => {
// // // // //     const value = Number(item?.distance ?? 0);
// // // // //     return Number.isFinite(value) ? value : 0;
// // // // //   };

// // // // //   const getPreviousTeachers = (item) =>
// // // // //     Array.isArray(item?.previous_teachers)
// // // // //       ? item.previous_teachers
// // // // //       : [];

// // // // //   const getProgrammingLanguages = (item) =>
// // // // //     Array.isArray(item?.programming_languages)
// // // // //       ? item.programming_languages
// // // // //       : [];

// // // // //   const isTutorSelected = (tutorId) =>
// // // // //     selectedTutors.some(
// // // // //       (tutor) => Number(tutor.tutor_id) === Number(tutorId)
// // // // //     );

// // // // //   const clearSelectedTutors = () => {
// // // // //     setSelectedTutors([]);
// // // // //     setSelectedRequestDay("");
// // // // //     setSelectedRequestTime("");
// // // // //     setRequestModal(false);
// // // // //   };

// // // // //   const resetAcceleratedPlanFields = () => {
// // // // //     setPlanType("Normal");
// // // // //     setRequestedDurationWeeks("");
// // // // //     setRequestedClassesPerWeek("");
// // // // //     setPlanStartDate("");
// // // // //   };

// // // // //   const resetRequestFields = () => {
// // // // //     setLearningMode("FullTime");
// // // // //     setLearningDuration("");
// // // // //     setLearningDurationUnit("Weeks");
// // // // //     resetAcceleratedPlanFields();
// // // // //   };

// // // // //   // =====================================================
// // // // //   // SELECT / UNSELECT TUTOR
// // // // //   // =====================================================

  
// // // // // const toggleTutorSelection = (item) => {
// // // // //   const tutorId = Number(item?.tutor_id);

// // // // //   if (!Number.isInteger(tutorId) || tutorId <= 0) {
// // // // //     Alert.alert("Error", "Invalid tutor selected.");
// // // // //     return;
// // // // //   }

// // // // //   if (isTutorSelected(tutorId)) {
// // // // //     const updated = selectedTutors.filter(
// // // // //       (tutor) => Number(tutor.tutor_id) !== tutorId
// // // // //     );

// // // // //     setSelectedTutors(updated);

// // // // //     // Keep the first selected tutor's schedule for compatibility
// // // // //     setSelectedRequestDay(updated[0]?.day || "");
// // // // //     setSelectedRequestTime(updated[0]?.time || "");

// // // // //     if (updated.length === 0) {
// // // // //       setRequestModal(false);
// // // // //     }

// // // // //     return;
// // // // //   }

// // // // //   if (item?.is_available === false) {
// // // // //     Alert.alert(
// // // // //       "Tutor Unavailable",
// // // // //       item?.availability_message ||
// // // // //         "This tutor is unavailable for this slot."
// // // // //     );
// // // // //     return;
// // // // //   }

// // // // //   const itemDay = String(item?.day || "").trim();
// // // // //   const itemTime = String(item?.time || "").trim();

// // // // //   if (!itemDay || !itemTime) {
// // // // //     Alert.alert(
// // // // //       "Invalid Schedule",
// // // // //       "Tutor day or time is missing."
// // // // //     );
// // // // //     return;
// // // // //   }

// // // // //   const selectedTutor = {
// // // // //     tutor_id: tutorId,
// // // // //     tutor_name: item?.tutor_name || "Tutor",
// // // // //     location: item?.location || "",
// // // // //     distance: item?.distance ?? 0,
// // // // //     tutor_radius: item?.tutor_radius ?? 0,
// // // // //     institute: item?.institute || "",
// // // // //     grade: item?.grade || "",
// // // // //     hourly_rate: item?.hourly_rate ?? 0,
// // // // //     average_rating: item?.average_rating ?? 0,
// // // // //     total_reviews: item?.total_reviews ?? 0,
// // // // //     lab_completed: item?.lab_completed === true,
// // // // //     previous_teachers: getPreviousTeachers(item),
// // // // //     programming_languages: getProgrammingLanguages(item),

// // // // //     // Individual tutor schedule
// // // // //     day: itemDay,
// // // // //     time: itemTime,

// // // // //     is_available: item?.is_available !== false,
// // // // //   };

// // // // //   setSelectedTutors((previous) => {
// // // // //     const updated = [...previous, selectedTutor];

// // // // //     // Keep first tutor schedule for compatibility
// // // // //     setSelectedRequestDay(updated[0]?.day || "");
// // // // //     setSelectedRequestTime(updated[0]?.time || "");

// // // // //     return updated;
// // // // //   });
// // // // // };


// // // // //   // =====================================================
// // // // //   // REQUEST MODAL
// // // // //   // =====================================================

  
// // // // // const openRequestModal = () => {
// // // // //   if (selectedTutors.length === 0) {
// // // // //     Alert.alert(
// // // // //       "Select Tutor",
// // // // //       "Please select at least one tutor."
// // // // //     );
// // // // //     return;
// // // // //   }

// // // // //   const invalidTutor = selectedTutors.find(
// // // // //     (tutor) =>
// // // // //       !tutor.tutor_id ||
// // // // //       !String(tutor.day || "").trim() ||
// // // // //       !String(tutor.time || "").trim()
// // // // //   );

// // // // //   if (invalidTutor) {
// // // // //     Alert.alert(
// // // // //       "Missing Schedule",
// // // // //       `Schedule is missing for ${invalidTutor.tutor_name || "a selected tutor"}.`
// // // // //     );
// // // // //     return;
// // // // //   }

// // // // //   resetRequestFields();
// // // // //   setRequestModal(true);
// // // // // };


// // // // //   const closeRequestModal = () => {
// // // // //     if (requestLoading) return;

// // // // //     setRequestModal(false);
// // // // //     resetRequestFields();
// // // // //   };

// // // // //   // =====================================================
// // // // //   // DATE VALIDATION
// // // // //   // =====================================================

// // // // //   const validateStartDate = (dateString) => {
// // // // //     const value = String(dateString || "").trim();

// // // // //     const match = value.match(
// // // // //       /^(\d{4})-(\d{2})-(\d{2})$/
// // // // //     );

// // // // //     if (!match) {
// // // // //       return {
// // // // //         valid: false,
// // // // //         message: "Enter date in YYYY-MM-DD format.",
// // // // //       };
// // // // //     }

// // // // //     const year = Number(match[1]);
// // // // //     const month = Number(match[2]);
// // // // //     const day = Number(match[3]);

// // // // //     const parsed = new Date(year, month - 1, day);

// // // // //     const validCalendarDate =
// // // // //       parsed.getFullYear() === year &&
// // // // //       parsed.getMonth() === month - 1 &&
// // // // //       parsed.getDate() === day;

// // // // //     if (!validCalendarDate) {
// // // // //       return {
// // // // //         valid: false,
// // // // //         message: "Please enter a valid calendar date.",
// // // // //       };
// // // // //     }

// // // // //     const today = new Date();
// // // // //     today.setHours(0, 0, 0, 0);

// // // // //     if (parsed < today) {
// // // // //       return {
// // // // //         valid: false,
// // // // //         message: "Start date cannot be in the past.",
// // // // //       };
// // // // //     }

// // // // //     return { valid: true, value };
// // // // //   };

// // // // //   // =====================================================
// // // // //   // CREATE REQUEST - MATCHES BACKEND DTO
// // // // //   // =====================================================

  
// // // // // const sendRequest = async () => {
// // // // //   if (requestLoading) return;

// // // // //   try {
// // // // //     // STEP 1: Basic validation

// // // // //     if (!courseId) {
// // // // //       Alert.alert("Validation Error", "Course is not selected.");
// // // // //       return;
// // // // //     }

// // // // //     if (selectedTutors.length === 0) {
// // // // //       Alert.alert("Validation Error", "Select at least one tutor.");
// // // // //       return;
// // // // //     }

// // // // //     // STEP 2: Validate individual tutor schedules

// // // // //     const invalidTutor = selectedTutors.find(
// // // // //       (tutor) =>
// // // // //         !Number.isInteger(Number(tutor.tutor_id)) ||
// // // // //         Number(tutor.tutor_id) <= 0 ||
// // // // //         !String(tutor.day || "").trim() ||
// // // // //         !String(tutor.time || "").trim()
// // // // //     );

// // // // //     if (invalidTutor) {
// // // // //       Alert.alert(
// // // // //         "Invalid Schedule",
// // // // //         `Day or time is missing for ${invalidTutor.tutor_name || "a selected tutor"}.`
// // // // //       );
// // // // //       return;
// // // // //     }

// // // // //     // STEP 3: Learning mode

// // // // //     if (
// // // // //       learningMode !== "FullTime" &&
// // // // //       learningMode !== "SpecificTime"
// // // // //     ) {
// // // // //       Alert.alert("Validation Error", "Invalid learning mode.");
// // // // //       return;
// // // // //     }

// // // // //     // STEP 4: Learning duration

// // // // //     let durationValue = null;
// // // // //     let durationUnitValue = null;

// // // // //     if (learningMode === "SpecificTime") {
// // // // //       const parsedDuration = Number(
// // // // //         String(learningDuration).trim()
// // // // //       );

// // // // //       if (
// // // // //         !String(learningDuration).trim() ||
// // // // //         !Number.isFinite(parsedDuration) ||
// // // // //         parsedDuration <= 0
// // // // //       ) {
// // // // //         Alert.alert(
// // // // //           "Invalid Duration",
// // // // //           "Enter a duration greater than zero."
// // // // //         );
// // // // //         return;
// // // // //       }

// // // // //       durationValue = parsedDuration;
// // // // //       durationUnitValue = learningDurationUnit;
// // // // //     }

// // // // //     // STEP 5: Individual tutor requests
// // // // //     // Preserve selected order because backend creates tutor sequence
// // // // //     // according to the order of tutor_requests.

// // // // //     const tutorRequests = [];
// // // // //     const uniqueTutorIds = new Set();

// // // // //     for (const tutor of selectedTutors) {
// // // // //       const tutorId = Number(tutor.tutor_id);

// // // // //       if (!Number.isInteger(tutorId) || tutorId <= 0) {
// // // // //         Alert.alert(
// // // // //           "Validation Error",
// // // // //           "Invalid tutor selected."
// // // // //         );
// // // // //         return;
// // // // //       }

// // // // //       if (uniqueTutorIds.has(tutorId)) {
// // // // //         Alert.alert(
// // // // //           "Duplicate Tutor",
// // // // //           "A tutor cannot be selected more than once."
// // // // //         );
// // // // //         return;
// // // // //       }

// // // // //       uniqueTutorIds.add(tutorId);

// // // // //       tutorRequests.push({
// // // // //         tutor_id: tutorId,
// // // // //         day: String(tutor.day).trim(),
// // // // //         time: String(tutor.time).trim(),
// // // // //       });
// // // // //     }

// // // // //     if (tutorRequests.length === 0) {
// // // // //       Alert.alert(
// // // // //         "Validation Error",
// // // // //         "No valid tutor selected."
// // // // //       );
// // // // //       return;
// // // // //     }

// // // // //     // STEP 6: Course plan defaults

// // // // //     let requestedWeeks = null;
// // // // //     let requestedClasses = null;
// // // // //     let startDateValue = null;

// // // // //     if (planType === "Accelerated") {
// // // // //       requestedWeeks = Number(
// // // // //         String(requestedDurationWeeks).trim()
// // // // //       );

// // // // //       requestedClasses = Number(
// // // // //         String(requestedClassesPerWeek).trim()
// // // // //       );

// // // // //       if (
// // // // //         !Number.isInteger(requestedWeeks) ||
// // // // //         requestedWeeks <= 0
// // // // //       ) {
// // // // //         Alert.alert(
// // // // //           "Invalid Duration",
// // // // //           "Enter a valid accelerated duration in weeks."
// // // // //         );
// // // // //         return;
// // // // //       }

// // // // //       if (
// // // // //         !Number.isInteger(requestedClasses) ||
// // // // //         requestedClasses <= 0
// // // // //       ) {
// // // // //         Alert.alert(
// // // // //           "Invalid Classes",
// // // // //           "Enter a valid number of classes per week."
// // // // //         );
// // // // //         return;
// // // // //       }

// // // // //       // STEP 7: Validate against Admin's original plan

// // // // //       if (hasStandardPlan) {
// // // // //         if (requestedWeeks >= standardDurationWeeks) {
// // // // //           Alert.alert(
// // // // //             "Invalid Accelerated Duration",
// // // // //             `Accelerated duration must be shorter than the standard duration of ${standardDurationWeeks} weeks.`
// // // // //           );
// // // // //           return;
// // // // //         }

// // // // //         const requestedTotal =
// // // // //           requestedWeeks * requestedClasses;

// // // // //         if (requestedTotal !== originalTotalClasses) {
// // // // //           Alert.alert(
// // // // //             "Invalid Course Plan",
// // // // //             `Total classes must remain equal to the Admin's original plan.\n\n` +
// // // // //               `Original duration: ${standardDurationWeeks} weeks\n` +
// // // // //               `Original classes per week: ${standardClassesPerWeek}\n` +
// // // // //               `Original total classes: ${originalTotalClasses}\n\n` +
// // // // //               `Your requested total: ${requestedTotal}\n\n` +
// // // // //               `Please adjust duration or classes per week.`
// // // // //           );
// // // // //           return;
// // // // //         }
// // // // //       }

// // // // //       // STEP 8: Start date

// // // // //       const dateValidation = validateStartDate(planStartDate);

// // // // //       if (!dateValidation.valid) {
// // // // //         Alert.alert(
// // // // //           "Invalid Start Date",
// // // // //           dateValidation.message
// // // // //         );
// // // // //         return;
// // // // //       }

// // // // //       startDateValue = dateValidation.value;
// // // // //     } else if (planType !== "Normal") {
// // // // //       Alert.alert("Validation Error", "Invalid course plan.");
// // // // //       return;
// // // // //     }

// // // // //     // IMPORTANT:
// // // // //     // Normal plan:
// // // // //     // requested_duration_weeks = null
// // // // //     // requested_classes_per_week = null
// // // // //     // start_date = null
// // // // //     //
// // // // //     // Backend automatically uses Admin's original course settings.

// // // // //     // STEP 9: EXACT REQUEST BODY
// // // // //     // Matches the new CreateRequestDto.

// // // // //     const requestBody = {
// // // // //       course_id: Number(courseId),

// // // // //       // Every tutor has an individual day and time
// // // // //       tutor_requests: tutorRequests,

// // // // //       learning_mode: learningMode,
// // // // //       learning_duration: durationValue,
// // // // //       learning_duration_unit: durationUnitValue,

// // // // //       plan_type: planType,
// // // // //       requested_duration_weeks: requestedWeeks,
// // // // //       requested_classes_per_week: requestedClasses,
// // // // //       start_date: startDateValue,
// // // // //     };

// // // // //     console.log(
// // // // //       "CREATE REQUEST BODY:",
// // // // //       JSON.stringify(requestBody, null, 2)
// // // // //     );

// // // // //     // STEP 10: Authentication

// // // // //     const token = await AsyncStorage.getItem("token");

// // // // //     if (!token) {
// // // // //       Alert.alert(
// // // // //         "Authentication Error",
// // // // //         "Your login session has expired. Please login again."
// // // // //       );
// // // // //       return;
// // // // //     }

// // // // //     // STEP 11: API CALL

// // // // //     setRequestLoading(true);

// // // // //     const response = await fetch(
// // // // //       `${BASE_URL}/Student/create-request`,
// // // // //       {
// // // // //         method: "POST",
// // // // //         headers: {
// // // // //           Accept: "application/json",
// // // // //           "Content-Type": "application/json",
// // // // //           Authorization: `Bearer ${token}`,
// // // // //         },
// // // // //         body: JSON.stringify(requestBody),
// // // // //       }
// // // // //     );

// // // // //     const responseText = await response.text();

// // // // //     let data = {};

// // // // //     try {
// // // // //       data = responseText
// // // // //         ? JSON.parse(responseText)
// // // // //         : {};
// // // // //     } catch {
// // // // //       data = {
// // // // //         message: responseText || "Unknown server response.",
// // // // //       };
// // // // //     }

// // // // //     console.log("CREATE REQUEST STATUS:", response.status);

// // // // //     console.log(
// // // // //       "CREATE REQUEST RESPONSE:",
// // // // //       JSON.stringify(data, null, 2)
// // // // //     );

// // // // //     // STEP 12: SUCCESS RESPONSE

// // // // //     if (response.ok && data?.success === true) {
// // // // //       let successMessage =
// // // // //         data?.message || "Tutor request created successfully.";

// // // // //       successMessage +=
// // // // //         `\n\nRequest Group ID: ${data?.request_group_id ?? "N/A"}`;

// // // // //       successMessage +=
// // // // //         `\nRequest ID: ${data?.request_id ?? "N/A"}`;

// // // // //       successMessage +=
// // // // //         `\nCourse Plan ID: ${data?.plan_id ?? "N/A"}`;

// // // // //       successMessage +=
// // // // //         `\n\nTotal Tutors: ${data?.total_tutors ?? tutorRequests.length}`;

// // // // //       successMessage +=
// // // // //         `\nCurrent Tutor: #${data?.current_tutor_id ?? "N/A"}`;

// // // // //       successMessage +=
// // // // //         `\nTutor Sequence: ${data?.current_tutor_sequence ?? 1}`;

// // // // //       successMessage +=
// // // // //         `\nPlan Type: ${data?.plan_type ?? planType}`;

// // // // //       successMessage +=
// // // // //         `\n\nOriginal Duration: ${data?.original_duration_weeks ?? "N/A"} weeks`;

// // // // //       successMessage +=
// // // // //         `\nOriginal Classes/Week: ${data?.original_classes_per_week ?? "N/A"}`;

// // // // //       successMessage +=
// // // // //         `\nRequested Duration: ${data?.requested_duration_weeks ?? "N/A"} weeks`;

// // // // //       successMessage +=
// // // // //         `\nRequested Classes/Week: ${data?.requested_classes_per_week ?? "N/A"}`;

// // // // //       successMessage +=
// // // // //         `\nTotal Classes: ${data?.total_classes ?? "N/A"}`;

// // // // //       successMessage +=
// // // // //         `\nStart Date: ${data?.start_date ?? "N/A"}`;

// // // // //       // Show each tutor's individual schedule

// // // // //       const returnedTutorRequests = Array.isArray(data?.tutor_requests)
// // // // //         ? data.tutor_requests
// // // // //         : [];

// // // // //       if (returnedTutorRequests.length > 0) {
// // // // //         successMessage += "\n\nSelected Tutor Schedules:";

// // // // //         returnedTutorRequests.forEach((tutor, index) => {
// // // // //           successMessage +=
// // // // //             `\n\n${index + 1}. Tutor #${tutor.tutor_id}` +
// // // // //             `\nDay: ${tutor.day}` +
// // // // //             `\nTime: ${tutor.time}` +
// // // // //             `\nStatus: ${tutor.status}`;
// // // // //         });
// // // // //       }

// // // // //       if (data?.response_deadline) {
// // // // //         successMessage +=
// // // // //           "\n\nThe first selected tutor has 2 minutes to accept your request.";
// // // // //       }

// // // // //       // Clear screen selection only after successful request.

// // // // //       setRequestModal(false);
// // // // //       clearSelectedTutors();
// // // // //       resetRequestFields();

// // // // //       Alert.alert(
// // // // //         "Request Sent Successfully",
// // // // //         successMessage,
// // // // //         [
// // // // //           {
// // // // //             text: "OK",
// // // // //             onPress: () => {
// // // // //               // Keep user on this screen.
// // // // //               // Refresh tutor availability.
// // // // //               fetchTutors(sortBy);
// // // // //             },
// // // // //           },
// // // // //         ]
// // // // //       );

// // // // //       return;
// // // // //     }

// // // // //     // STEP 13: BACKEND VALIDATION ERRORS

// // // // //     const serverMessage =
// // // // //       data?.message ||
// // // // //       data?.error ||
// // // // //       data?.title ||
// // // // //       data?.detail ||
// // // // //       `Server returned HTTP ${response.status}.`;

// // // // //     let extraMessage = "";

// // // // //     if (data?.request_group_id) {
// // // // //       extraMessage +=
// // // // //         `\n\nExisting Request Group ID: ${data.request_group_id}`;
// // // // //     }

// // // // //     if (
// // // // //       Array.isArray(data?.missing_tutor_ids) &&
// // // // //       data.missing_tutor_ids.length > 0
// // // // //     ) {
// // // // //       extraMessage +=
// // // // //         `\n\nMissing Tutor IDs: ${data.missing_tutor_ids.join(", ")}`;
// // // // //     }

// // // // //     if (
// // // // //       Array.isArray(data?.duplicate_tutor_ids) &&
// // // // //       data.duplicate_tutor_ids.length > 0
// // // // //     ) {
// // // // //       extraMessage +=
// // // // //         `\n\nDuplicate Tutor IDs: ${data.duplicate_tutor_ids.join(", ")}`;
// // // // //     }

// // // // //     if (data?.original_total_classes != null) {
// // // // //       extraMessage +=
// // // // //         `\n\nOriginal Total Classes: ${data.original_total_classes}`;
// // // // //     }

// // // // //     if (data?.requested_total_classes != null) {
// // // // //       extraMessage +=
// // // // //         `\nRequested Total Classes: ${data.requested_total_classes}`;
// // // // //     }

// // // // //     if (data?.error) {
// // // // //       extraMessage += `\n\nDetails: ${data.error}`;
// // // // //     }

// // // // //     Alert.alert(
// // // // //       `Request Failed (${response.status})`,
// // // // //       serverMessage + extraMessage
// // // // //     );
// // // // //   } catch (error) {
// // // // //     console.log("CREATE REQUEST ERROR:", error);

// // // // //     Alert.alert(
// // // // //       "Request Failed",
// // // // //       error?.message || "Unable to connect to the server."
// // // // //     );
// // // // //   } finally {
// // // // //     setRequestLoading(false);
// // // // //   }
// // // // // };


// // // // //   // =====================================================
// // // // //   // FLATTEN TUTOR RESPONSE
// // // // //   // =====================================================

// // // // //   const flattenedTutors = useMemo(() => {
// // // // //     return tutorsData.flatMap((tutor) => {
// // // // //       const slots = Array.isArray(tutor?.common_slots)
// // // // //         ? tutor.common_slots
// // // // //         : [];

// // // // //       const information = {
// // // // //         tutor_id: tutor?.tutor_id,
// // // // //         tutor_name: tutor?.tutor_name,
// // // // //         location: tutor?.location,
// // // // //         distance: tutor?.distance,
// // // // //         tutor_radius: tutor?.tutor_radius,
// // // // //         institute: tutor?.institute,
// // // // //         grade: tutor?.grade,
// // // // //         hourly_rate: tutor?.hourly_rate,
// // // // //         average_rating: tutor?.average_rating,
// // // // //         total_reviews: tutor?.total_reviews,
// // // // //         lab_completed: tutor?.lab_completed === true,
// // // // //         previous_teachers: getPreviousTeachers(tutor),
// // // // //         programming_languages: getProgrammingLanguages(tutor),
// // // // //       };

// // // // //       if (slots.length === 0) {
// // // // //         return [{
// // // // //           ...information,
// // // // //           id: `tutor-${tutor?.tutor_id}`,
// // // // //           day: "",
// // // // //           time: "",
// // // // //           is_available: false,
// // // // //           availability_message: "No common schedule available.",
// // // // //         }];
// // // // //       }

// // // // //       return slots.map((slot, index) => ({
// // // // //         ...information,
// // // // //         id: `${tutor?.tutor_id}-${slot?.day}-${slot?.time}-${index}`,
// // // // //         day: slot?.day || "",
// // // // //         time: slot?.time || "",
// // // // //         is_available: slot?.is_available !== false,
// // // // //         availability_message: slot?.availability_message || "",
// // // // //         request_type: slot?.request_type || "",
// // // // //         class_date: slot?.class_date || null,
// // // // //       }));
// // // // //     });
// // // // //   }, [tutorsData]);

// // // // //   // =====================================================
// // // // //   // SEARCH FILTER
// // // // //   // =====================================================

// // // // //   const filteredTutors = useMemo(() => {
// // // // //     const searchText = String(search || "")
// // // // //       .trim()
// // // // //       .toLowerCase();

// // // // //     if (!searchText) return flattenedTutors;

// // // // //     return flattenedTutors.filter((item) => {
// // // // //       const basicMatch = [
// // // // //         item?.tutor_name,
// // // // //         item?.institute,
// // // // //         item?.grade,
// // // // //       ].some((value) =>
// // // // //         String(value || "").toLowerCase().includes(searchText)
// // // // //       );

// // // // //       const teacherMatch = getPreviousTeachers(item).some(
// // // // //         (teacher) =>
// // // // //           [
// // // // //             teacher?.teacher_name,
// // // // //             teacher?.institute,
// // // // //             teacher?.course_id,
// // // // //             teacher?.study_year,
// // // // //             teacher?.description,
// // // // //           ].some((value) =>
// // // // //             String(value || "").toLowerCase().includes(searchText)
// // // // //           )
// // // // //       );

// // // // //       const languageMatch = getProgrammingLanguages(item).some(
// // // // //         (language) =>
// // // // //           String(language?.language_name || "")
// // // // //             .toLowerCase()
// // // // //             .includes(searchText)
// // // // //       );

// // // // //       return basicMatch || teacherMatch || languageMatch;
// // // // //     });
// // // // //   }, [flattenedTutors, search]);

// // // // //   // =====================================================
// // // // //   // RENDER PREVIOUS TEACHERS
// // // // //   // =====================================================

// // // // //   const renderPreviousTeachers = (item) => {
// // // // //     const teachers = getPreviousTeachers(item);

// // // // //     return (
// // // // //       <View style={styles.extraSection}>
// // // // //         <View style={styles.sectionHeading}>
// // // // //           <Icon name="person-search" size={18} color={PRIMARY_COLOR} />
// // // // //           <Text style={styles.sectionTitle}>
// // // // //             Previously Studied Under
// // // // //           </Text>
// // // // //         </View>

// // // // //         {teachers.length > 0 ? (
// // // // //           teachers.map((teacher, index) => (
// // // // //             <View
// // // // //               key={`${teacher?.previous_teacher_id || index}-${index}`}
// // // // //               style={styles.teacherItem}
// // // // //             >
// // // // //               <Icon name="school" size={17} color={PRIMARY_COLOR} />

// // // // //               <View style={{ flex: 1, marginLeft: 9 }}>
// // // // //                 <Text style={styles.teacherName}>
// // // // //                   {teacher?.teacher_name || "Teacher unavailable"}
// // // // //                 </Text>

// // // // //                 {!!teacher?.institute && (
// // // // //                   <Text style={styles.smallText}>
// // // // //                     Institute: {teacher.institute}
// // // // //                   </Text>
// // // // //                 )}

// // // // //                 {!!teacher?.course_id && (
// // // // //                   <Text style={styles.smallText}>
// // // // //                     Course ID: {teacher.course_id}
// // // // //                   </Text>
// // // // //                 )}

// // // // //                 {!!teacher?.study_year && (
// // // // //                   <Text style={styles.smallText}>
// // // // //                     Study Year: {teacher.study_year}
// // // // //                   </Text>
// // // // //                 )}

// // // // //                 {!!teacher?.description && (
// // // // //                   <Text style={styles.smallText}>
// // // // //                     {teacher.description}
// // // // //                   </Text>
// // // // //                 )}
// // // // //               </View>
// // // // //             </View>
// // // // //           ))
// // // // //         ) : (
// // // // //           <Text style={styles.mutedText}>
// // // // //             No previous teacher information provided.
// // // // //           </Text>
// // // // //         )}
// // // // //       </View>
// // // // //     );
// // // // //   };

// // // // //   // =====================================================
// // // // //   // RENDER PROGRAMMING LANGUAGES
// // // // //   // =====================================================

// // // // //   const renderProgrammingLanguages = (item) => {
// // // // //     const languages = getProgrammingLanguages(item);

// // // // //     return (
// // // // //       <View style={styles.extraSection}>
// // // // //         <View style={styles.sectionHeading}>
// // // // //           <Icon name="code" size={18} color={PRIMARY_COLOR} />
// // // // //           <Text style={styles.sectionTitle}>
// // // // //             Programming Languages
// // // // //           </Text>
// // // // //         </View>

// // // // //         {languages.length > 0 ? (
// // // // //           <View style={styles.chipContainer}>
// // // // //             {languages.map((language, index) => (
// // // // //               <View
// // // // //                 key={`${language?.language_id || index}-${index}`}
// // // // //                 style={styles.chip}
// // // // //               >
// // // // //                 <Text style={styles.chipText}>
// // // // //                   {language?.language_name || "Unknown"}
// // // // //                 </Text>
// // // // //               </View>
// // // // //             ))}
// // // // //           </View>
// // // // //         ) : (
// // // // //           <Text style={styles.mutedText}>
// // // // //             No programming languages provided.
// // // // //           </Text>
// // // // //         )}
// // // // //       </View>
// // // // //     );
// // // // //   };

// // // // //   // =====================================================
// // // // //   // RENDER LAB STATUS
// // // // //   // =====================================================

// // // // //   const renderLabStatus = (item) => {
// // // // //     const completed = item?.lab_completed === true;

// // // // //     return (
// // // // //       <View style={styles.extraSection}>
// // // // //         <View style={styles.sectionHeading}>
// // // // //           <Icon name="science" size={18} color={PRIMARY_COLOR} />
// // // // //           <Text style={styles.sectionTitle}>Course Lab Status</Text>
// // // // //         </View>

// // // // //         <View
// // // // //           style={[
// // // // //             styles.labBadge,
// // // // //             {
// // // // //               backgroundColor: completed ? "#DCFCE7" : "#FEF3C7",
// // // // //             },
// // // // //           ]}
// // // // //         >
// // // // //           <Icon
// // // // //             name={completed ? "check-circle" : "info-outline"}
// // // // //             size={17}
// // // // //             color={completed ? "#15803D" : "#B45309"}
// // // // //           />

// // // // //           <Text
// // // // //             style={{
// // // // //               marginLeft: 7,
// // // // //               fontSize: 12,
// // // // //               fontWeight: "700",
// // // // //               color: completed ? "#15803D" : "#B45309",
// // // // //             }}
// // // // //           >
// // // // //             {completed
// // // // //               ? "Lab Attended / Completed"
// // // // //               : "Lab Not Completed"}
// // // // //           </Text>
// // // // //         </View>
// // // // //       </View>
// // // // //     );
// // // // //   };

// // // // //   // =====================================================
// // // // //   // RENDER SORT BUTTON
// // // // //   // =====================================================

// // // // //   const renderSortButton = (option) => {
// // // // //     const active = sortBy === option.key;

// // // // //     return (
// // // // //       <TouchableOpacity
// // // // //         key={option.key}
// // // // //         style={[
// // // // //           styles.sortButton,
// // // // //           active && styles.sortButtonActive,
// // // // //         ]}
// // // // //         onPress={() => setSortBy(option.key)}
// // // // //       >
// // // // //         <Text
// // // // //           style={[
// // // // //             styles.sortButtonText,
// // // // //             active && styles.sortButtonTextActive,
// // // // //           ]}
// // // // //         >
// // // // //           {option.label}
// // // // //         </Text>
// // // // //       </TouchableOpacity>
// // // // //     );
// // // // //   };

// // // // //   // =====================================================
// // // // //   // RENDER TUTOR CARD
// // // // //   // =====================================================

// // // // //   const renderTutor = ({ item }) => {
// // // // //     const unavailable = item?.is_available === false;
// // // // //     const selected = isTutorSelected(item?.tutor_id);

// // // // //     return (
// // // // //       <View
// // // // //         style={[
// // // // //           styles.card,
// // // // //           selected && styles.cardSelected,
// // // // //         ]}
// // // // //       >
// // // // //         <View style={styles.cardHeader}>
// // // // //           <View style={styles.avatar}>
// // // // //             <Text style={styles.avatarText}>
// // // // //               {item?.tutor_name
// // // // //                 ? item.tutor_name.charAt(0).toUpperCase()
// // // // //                 : "T"}
// // // // //             </Text>
// // // // //           </View>

// // // // //           <View style={{ flex: 1, marginLeft: 12 }}>
// // // // //             <Text style={styles.tutorName}>
// // // // //               {item?.tutor_name || "Tutor"}
// // // // //             </Text>

// // // // //             <View style={styles.ratingRow}>
// // // // //               <Icon name="star" size={16} color="#F59E0B" />
// // // // //               <Text style={styles.ratingText}>
// // // // //                 {getRating(item).toFixed(1)}
// // // // //               </Text>
// // // // //               <Text style={styles.mutedText}>
// // // // //                 ({getReviewCount(item)} reviews)
// // // // //               </Text>
// // // // //             </View>
// // // // //           </View>

// // // // //           <Icon
// // // // //             name={selected ? "check-circle" : "radio-button-unchecked"}
// // // // //             size={25}
// // // // //             color={selected ? PRIMARY_COLOR : "#CBD5E1"}
// // // // //           />
// // // // //         </View>

// // // // //         <View style={styles.infoRow}>
// // // // //           <Icon name="school" size={16} color="#64748B" />
// // // // //           <Text style={styles.infoText}>
// // // // //             {getInstitute(item)}
// // // // //           </Text>
// // // // //         </View>

// // // // //         <View style={styles.infoRow}>
// // // // //           <Icon name="grade" size={16} color="#64748B" />
// // // // //           <Text style={styles.infoText}>
// // // // //             Grade: {getGrade(item)}
// // // // //           </Text>
// // // // //         </View>

// // // // //         <View style={styles.infoRow}>
// // // // //           <Icon name="payments" size={16} color={PRIMARY_COLOR} />
// // // // //           <Text style={styles.feeText}>
// // // // //             Rs. {getHourlyRate(item)} / hour
// // // // //           </Text>
// // // // //         </View>

// // // // //         <View style={styles.infoRow}>
// // // // //           <Icon name="place" size={16} color="#64748B" />
// // // // //           <Text style={styles.infoText}>
// // // // //             {item?.location || "Location unavailable"}
// // // // //           </Text>
// // // // //         </View>

// // // // //         <View style={styles.infoRow}>
// // // // //           <Icon name="near-me" size={16} color="#64748B" />
// // // // //           <Text style={styles.infoText}>
// // // // //             {getDistance(item).toFixed(2)} km away
// // // // //           </Text>
// // // // //         </View>

// // // // //         {renderLabStatus(item)}
// // // // //         {renderPreviousTeachers(item)}
// // // // //         {renderProgrammingLanguages(item)}

// // // // //         <View
// // // // //           style={[
// // // // //             styles.slotCard,
// // // // //             {
// // // // //               backgroundColor: unavailable ? "#FFFBEB" : "#F0FDF4",
// // // // //               borderColor: unavailable ? "#FDE68A" : "#BBF7D0",
// // // // //             },
// // // // //           ]}
// // // // //         >
// // // // //           <View style={styles.infoRow}>
// // // // //             <Icon
// // // // //               name={unavailable ? "cancel" : "check-circle"}
// // // // //               size={18}
// // // // //               color={unavailable ? "#B45309" : "#15803D"}
// // // // //             />

// // // // //             <Text
// // // // //               style={{
// // // // //                 fontSize: 13,
// // // // //                 fontWeight: "700",
// // // // //                 color: unavailable ? "#B45309" : "#15803D",
// // // // //               }}
// // // // //             >
// // // // //               {unavailable ? "Slot Unavailable" : "Available Slot"}
// // // // //             </Text>
// // // // //           </View>

// // // // //           <View style={styles.infoRow}>
// // // // //             <Icon name="event" size={16} color="#475569" />
// // // // //             <Text style={styles.infoText}>
// // // // //               {item?.day || "Day unavailable"}
// // // // //             </Text>
// // // // //           </View>

// // // // //           <View style={styles.infoRow}>
// // // // //             <Icon name="schedule" size={16} color="#475569" />
// // // // //             <Text style={styles.infoText}>
// // // // //               {item?.time || "Time unavailable"}
// // // // //             </Text>
// // // // //           </View>

// // // // //           {unavailable && (
// // // // //             <Text style={styles.warningText}>
// // // // //               {item?.availability_message ||
// // // // //                 "Tutor unavailable for this slot."}
// // // // //             </Text>
// // // // //           )}
// // // // //         </View>

// // // // //         <TouchableOpacity
// // // // //           style={[
// // // // //             styles.mainButton,
// // // // //             selected && { backgroundColor: "#15803D" },
// // // // //             unavailable && { opacity: 0.5 },
// // // // //           ]}
// // // // //           disabled={unavailable}
// // // // //           onPress={() => toggleTutorSelection(item)}
// // // // //         >
// // // // //           <Icon
// // // // //             name={selected ? "check-circle" : "add-circle-outline"}
// // // // //             size={19}
// // // // //             color="#FFFFFF"
// // // // //           />

// // // // //           <Text style={styles.mainButtonText}>
// // // // //             {selected ? "Tutor Selected" : "Select Tutor"}
// // // // //           </Text>
// // // // //         </TouchableOpacity>
// // // // //       </View>
// // // // //     );
// // // // //   };

// // // // //   // =====================================================
// // // // //   // MAIN UI
// // // // //   // =====================================================

// // // // //   return (
// // // // //     <SafeAreaView style={styles.container}>
// // // // //       <StatusBar
// // // // //         barStyle="dark-content"
// // // // //         backgroundColor="#F8FAFC"
// // // // //       />

// // // // //       {/* HEADER */}

// // // // //       <View style={styles.topBar}>
// // // // //         <TouchableOpacity
// // // // //           style={styles.backButton}
// // // // //           onPress={() => navigation.goBack()}
// // // // //         >
// // // // //           <Icon name="arrow-back" size={22} color="#0F172A" />
// // // // //         </TouchableOpacity>

// // // // //         <View style={{ flex: 1, alignItems: "center" }}>
// // // // //           <Text style={styles.headerSubtitle}>
// // // // //             TUTOR DISCOVERY
// // // // //           </Text>

// // // // //           <Text style={styles.headerTitle} numberOfLines={1}>
// // // // //             {courseName || "Available Tutors"}
// // // // //           </Text>
// // // // //         </View>

// // // // //         <View style={{ width: 40 }} />
// // // // //       </View>

// // // // //       {/* SEARCH */}

// // // // //       <View style={styles.searchContainer}>
// // // // //         <Icon name="search" size={20} color="#94A3B8" />

// // // // //         <TextInput
// // // // //           placeholder="Search tutor, teacher, institute..."
// // // // //           placeholderTextColor="#94A3B8"
// // // // //           value={search}
// // // // //           onChangeText={setSearch}
// // // // //           style={styles.searchInput}
// // // // //         />

// // // // //         {search.length > 0 && (
// // // // //           <TouchableOpacity onPress={() => setSearch("")}>
// // // // //             <Icon name="close" size={19} color="#94A3B8" />
// // // // //           </TouchableOpacity>
// // // // //         )}
// // // // //       </View>

// // // // //       {/* SORT */}

// // // // //       <View style={styles.sortSection}>
// // // // //         <Text style={styles.sortLabel}>Sort by:</Text>

// // // // //         <View style={styles.sortRow}>
// // // // //           {SORT_OPTIONS.map(renderSortButton)}
// // // // //         </View>
// // // // //       </View>

// // // // //       {/* SELECTED TUTORS */}

// // // // //       {selectedTutors.length > 0 && (
// // // // //         <View style={styles.selectionBar}>
// // // // //           <View style={{ flex: 1 }}>
// // // // //             <Text style={styles.selectionTitle}>
// // // // //               {selectedTutors.length} Tutor(s) Selected
// // // // //             </Text>

// // // // //             <Text style={styles.mutedText}>
// // // // //               Individual schedules selected
// // // // //             </Text>
// // // // //           </View>

// // // // //           <TouchableOpacity
// // // // //             style={styles.clearButton}
// // // // //             onPress={clearSelectedTutors}
// // // // //           >
// // // // //             <Icon name="delete-outline" size={19} color="#64748B" />
// // // // //           </TouchableOpacity>

// // // // //           <TouchableOpacity
// // // // //             style={styles.continueButton}
// // // // //             onPress={openRequestModal}
// // // // //           >
// // // // //             <Text style={styles.continueText}>Continue</Text>
// // // // //             <Icon name="arrow-forward" size={17} color="#FFFFFF" />
// // // // //           </TouchableOpacity>
// // // // //         </View>
// // // // //       )}


// // // // //       {/* TUTOR LIST */}

// // // // //       {loading ? (
// // // // //         <View style={styles.centerContainer}>
// // // // //           <ActivityIndicator
// // // // //             size="large"
// // // // //             color={PRIMARY_COLOR}
// // // // //           />
// // // // //           <Text style={styles.mutedText}>
// // // // //             Finding tutors nearby...
// // // // //           </Text>
// // // // //         </View>
// // // // //       ) : (
// // // // //         <FlatList
// // // // //           data={filteredTutors}
// // // // //           keyExtractor={(item) => String(item.id)}
// // // // //           renderItem={renderTutor}
// // // // //           extraData={selectedTutors}
// // // // //           showsVerticalScrollIndicator={false}
// // // // //           keyboardShouldPersistTaps="handled"
// // // // //           contentContainerStyle={styles.listContent}
// // // // //           ListEmptyComponent={
// // // // //             <View style={styles.emptyContainer}>
// // // // //               <Icon name="search-off" size={42} color="#94A3B8" />
// // // // //               <Text style={styles.emptyTitle}>
// // // // //                 No Tutors Available
// // // // //               </Text>
// // // // //               <Text style={styles.mutedText}>
// // // // //                 Try changing your search or sort option.
// // // // //               </Text>
// // // // //             </View>
// // // // //           }
// // // // //         />
// // // // //       )}

// // // // //       {/* ================================================= */}
// // // // //       {/* REQUEST MODAL */}
// // // // //       {/* ================================================= */}

// // // // //       <Modal
// // // // //         visible={requestModal}
// // // // //         transparent
// // // // //         animationType="slide"
// // // // //         onRequestClose={closeRequestModal}
// // // // //       >
// // // // //         <View style={styles.modalOverlay}>
// // // // //           <View style={styles.modalCard}>
// // // // //             <View style={styles.modalHeader}>
// // // // //               <View>
// // // // //                 <Text style={styles.modalTitle}>
// // // // //                   Class Request
// // // // //                 </Text>
// // // // //                 <Text style={styles.mutedText}>
// // // // //                   {selectedTutors.length} tutor(s) selected
// // // // //                 </Text>
// // // // //               </View>

// // // // //               <TouchableOpacity
// // // // //                 onPress={closeRequestModal}
// // // // //                 disabled={requestLoading}
// // // // //               >
// // // // //                 <Icon name="close" size={23} color="#64748B" />
// // // // //               </TouchableOpacity>
// // // // //             </View>

// // // // //             <ScrollView
// // // // //               contentContainerStyle={styles.modalBody}
// // // // //               showsVerticalScrollIndicator={false}
// // // // //               keyboardShouldPersistTaps="handled"
// // // // //             >
              
// // // // //             {/* SELECTED TUTORS */}

// // // // //             <Text style={styles.fieldLabel}>
// // // // //               Selected Tutors & Individual Schedules
// // // // //             </Text>

// // // // //             {selectedTutors.map((tutor, index) => (
// // // // //               <View
// // // // //                 key={`${tutor.tutor_id}-${index}`}
// // // // //                 style={styles.selectedTutorRow}
// // // // //               >
// // // // //                 <View style={{ flex: 1 }}>
// // // // //                   <Text style={styles.teacherName}>
// // // // //                     {index + 1}. {tutor.tutor_name}
// // // // //                   </Text>

// // // // //                   <Text style={styles.mutedText}>
// // // // //                     {tutor.institute || "Institute unavailable"}
// // // // //                   </Text>

// // // // //                   <View style={{ marginTop: 6 }}>
// // // // //                     <Text style={styles.infoText}>
// // // // //                       Day: {tutor.day}
// // // // //                     </Text>

// // // // //                     <Text style={styles.infoText}>
// // // // //                       Time: {tutor.time}
// // // // //                     </Text>
// // // // //                   </View>
// // // // //                 </View>

// // // // //                 <TouchableOpacity
// // // // //                   disabled={requestLoading}
// // // // //                   onPress={() => toggleTutorSelection(tutor)}
// // // // //                 >
// // // // //                   <Icon name="close" size={20} color="#64748B" />
// // // // //                 </TouchableOpacity>
// // // // //               </View>
// // // // //             ))}

// // // // //             {/* INDIVIDUAL SCHEDULE NOTICE */}

// // // // //             <View style={styles.summaryCard}>
// // // // //               <Text style={styles.fieldLabel}>
// // // // //                 Request Queue
// // // // //               </Text>

// // // // //               <Text style={styles.infoText}>
// // // // //                 Total selected tutors: {selectedTutors.length}
// // // // //               </Text>

// // // // //               <Text style={styles.infoText}>
// // // // //                 First tutor: {selectedTutors[0]?.tutor_name || "N/A"}
// // // // //               </Text>

// // // // //               <Text style={styles.infoText}>
// // // // //                 Each tutor receives their own selected day and time.
// // // // //               </Text>
// // // // //             </View>

// // // // //             <View style={styles.notice}>
// // // // //               <Icon
// // // // //                 name="info-outline"
// // // // //                 size={19}
// // // // //                 color={PRIMARY_COLOR}
// // // // //               />

// // // // //               <Text style={styles.noticeText}>
// // // // //                 The first selected tutor receives your request first.
// // // // //                 If they reject or do not accept within 2 minutes,
// // // // //                 the request moves to the next selected tutor.
// // // // //                 Each tutor keeps their own selected schedule.
// // // // //               </Text>
// // // // //             </View>


// // // // //               {/* SLOT */}

// // // // //               <View style={styles.summaryCard}>
// // // // //                 <Text style={styles.fieldLabel}>
// // // // //                   Selected Schedule
// // // // //                 </Text>

// // // // //                 <Text style={styles.infoText}>
// // // // //                   Day: {selectedRequestDay}
// // // // //                 </Text>

// // // // //                 <Text style={styles.infoText}>
// // // // //                   Time: {selectedRequestTime}
// // // // //                 </Text>
// // // // //               </View>

// // // // //               <View style={styles.notice}>
// // // // //                 <Icon name="info-outline" size={19} color={PRIMARY_COLOR} />

// // // // //                 <Text style={styles.noticeText}>
// // // // //                   The first selected tutor receives your request first.
// // // // //                   If they do not accept within 2 minutes, the request
// // // // //                   moves to the next selected tutor.
// // // // //                 </Text>
// // // // //               </View>

// // // // //               {/* LEARNING MODE */}

// // // // //               {/* <Text style={styles.fieldLabel}>
// // // // //                 Learning Mode
// // // // //               </Text>

// // // // //               <View style={styles.segmentedControl}>
// // // // //                 {["FullTime", "SpecificTime"].map((mode) => (
// // // // //                   <TouchableOpacity
// // // // //                     key={mode}
// // // // //                     disabled={requestLoading}
// // // // //                     style={[
// // // // //                       styles.segmentButton,
// // // // //                       learningMode === mode &&
// // // // //                         styles.segmentButtonActive,
// // // // //                     ]}
// // // // //                     onPress={() => setLearningMode(mode)}
// // // // //                   >
// // // // //                     <Text
// // // // //                       style={[
// // // // //                         styles.segmentText,
// // // // //                         learningMode === mode &&
// // // // //                           styles.segmentTextActive,
// // // // //                       ]}
// // // // //                     >
// // // // //                       {mode === "FullTime"
// // // // //                         ? "Full Time"
// // // // //                         : "Specific Time"}
// // // // //                     </Text>
// // // // //                   </TouchableOpacity>
// // // // //                 ))}
// // // // //               </View>

// // // // //               {learningMode === "SpecificTime" && (
// // // // //                 <View style={styles.durationSection}>
// // // // //                   <Text style={styles.fieldLabel}>
// // // // //                     Learning Duration
// // // // //                   </Text>

// // // // //                   <TextInput
// // // // //                     style={styles.textInput}
// // // // //                     placeholder="Enter duration e.g. 4"
// // // // //                     placeholderTextColor="#94A3B8"
// // // // //                     keyboardType="numeric"
// // // // //                     value={learningDuration}
// // // // //                     onChangeText={setLearningDuration}
// // // // //                     editable={!requestLoading}
// // // // //                   />

// // // // //                   <Text style={styles.fieldLabel}>
// // // // //                     Duration Unit
// // // // //                   </Text>

// // // // //                   <View style={styles.chipContainer}>
// // // // //                     {DURATION_UNITS.map((unit) => (
// // // // //                       <TouchableOpacity
// // // // //                         key={unit}
// // // // //                         disabled={requestLoading}
// // // // //                         style={[
// // // // //                           styles.chip,
// // // // //                           learningDurationUnit === unit &&
// // // // //                             styles.chipActive,
// // // // //                         ]}
// // // // //                         onPress={() =>
// // // // //                           setLearningDurationUnit(unit)
// // // // //                         }
// // // // //                       >
// // // // //                         <Text
// // // // //                           style={[
// // // // //                             styles.chipText,
// // // // //                             learningDurationUnit === unit &&
// // // // //                               styles.chipTextActive,
// // // // //                           ]}
// // // // //                         >
// // // // //                           {unit}
// // // // //                         </Text>
// // // // //                       </TouchableOpacity>
// // // // //                     ))}
// // // // //                   </View>
// // // // //                 </View>
// // // // //               )} */}

// // // // //               {/* COURSE COMPLETION PLAN */}

// // // // //               <Text style={styles.fieldLabel}>
// // // // //                 Course Completion Plan
// // // // //               </Text>

// // // // //               <Text style={styles.helperText}>
// // // // //                 Normal follows the Admin's original course settings.
// // // // //                 Accelerated completes the same total classes in fewer
// // // // //                 weeks.
// // // // //               </Text>

// // // // //               {hasStandardPlan && (
// // // // //                 <View style={styles.summaryCard}>
// // // // //                   <Text style={styles.fieldLabel}>
// // // // //                     Admin's Original Course Plan
// // // // //                   </Text>

// // // // //                   <Text style={styles.infoText}>
// // // // //                     Duration: {standardDurationWeeks} weeks
// // // // //                   </Text>

// // // // //                   <Text style={styles.infoText}>
// // // // //                     Classes per week: {standardClassesPerWeek}
// // // // //                   </Text>

// // // // //                   <Text style={styles.infoText}>
// // // // //                     Total classes: {originalTotalClasses}
// // // // //                   </Text>
// // // // //                 </View>
// // // // //               )}

// // // // //               <View style={styles.segmentedControl}>
// // // // //                 {["Normal", "Accelerated"].map((type) => (
// // // // //                   <TouchableOpacity
// // // // //                     key={type}
// // // // //                     disabled={requestLoading}
// // // // //                     style={[
// // // // //                       styles.segmentButton,
// // // // //                       planType === type &&
// // // // //                         styles.segmentButtonActive,
// // // // //                     ]}
// // // // //                     onPress={() => {
// // // // //                       setPlanType(type);

// // // // //                       if (type === "Normal") {
// // // // //                         setRequestedDurationWeeks("");
// // // // //                         setRequestedClassesPerWeek("");
// // // // //                         setPlanStartDate("");
// // // // //                       }
// // // // //                     }}
// // // // //                   >
// // // // //                     <Text
// // // // //                       style={[
// // // // //                         styles.segmentText,
// // // // //                         planType === type &&
// // // // //                           styles.segmentTextActive,
// // // // //                       ]}
// // // // //                     >
// // // // //                       {type}
// // // // //                     </Text>
// // // // //                   </TouchableOpacity>
// // // // //                 ))}
// // // // //               </View>

// // // // //               {planType === "Normal" && (
// // // // //                 <View style={styles.successNotice}>
// // // // //                   <Icon name="check-circle" size={19} color="#15803D" />
// // // // //                   <Text style={styles.successNoticeText}>
// // // // //                     The Admin's standard course duration and classes
// // // // //                     per week will automatically be used by the backend.
// // // // //                     No accelerated settings are required.
// // // // //                   </Text>
// // // // //                 </View>
// // // // //               )}

// // // // //               {/* ACCELERATED PLAN */}

// // // // //               {planType === "Accelerated" && (
// // // // //                 <View style={styles.durationSection}>
// // // // //                   <View style={styles.notice}>
// // // // //                     <Icon
// // // // //                       name="info-outline"
// // // // //                       size={19}
// // // // //                       color={PRIMARY_COLOR}
// // // // //                     />

// // // // //                     <Text style={styles.noticeText}>
// // // // //                       Your requested total classes must equal the
// // // // //                       Admin's original total classes. Only the duration
// // // // //                       and weekly frequency can change.
// // // // //                     </Text>
// // // // //                   </View>

// // // // //                   <Text style={styles.fieldLabel}>
// // // // //                     Requested Duration (Weeks)
// // // // //                   </Text>

// // // // //                   <TextInput
// // // // //                     style={styles.textInput}
// // // // //                     placeholder="Example: 8"
// // // // //                     placeholderTextColor="#94A3B8"
// // // // //                     keyboardType="numeric"
// // // // //                     value={requestedDurationWeeks}
// // // // //                     onChangeText={setRequestedDurationWeeks}
// // // // //                     editable={!requestLoading}
// // // // //                   />

// // // // //                   <Text style={styles.fieldLabel}>
// // // // //                     Requested Classes Per Week
// // // // //                   </Text>

// // // // //                   <TextInput
// // // // //                     style={styles.textInput}
// // // // //                     placeholder="Example: 2"
// // // // //                     placeholderTextColor="#94A3B8"
// // // // //                     keyboardType="numeric"
// // // // //                     value={requestedClassesPerWeek}
// // // // //                     onChangeText={setRequestedClassesPerWeek}
// // // // //                     editable={!requestLoading}
// // // // //                   />

// // // // //                   {requestedDurationWeeks &&
// // // // //                     requestedClassesPerWeek && (
// // // // //                       <View style={styles.summaryCard}>
// // // // //                         <Text style={styles.fieldLabel}>
// // // // //                           Your Requested Plan
// // // // //                         </Text>

// // // // //                         <Text style={styles.infoText}>
// // // // //                           Duration: {requestedDurationWeeks} weeks
// // // // //                         </Text>

// // // // //                         <Text style={styles.infoText}>
// // // // //                           Classes per week: {requestedClassesPerWeek}
// // // // //                         </Text>

// // // // //                         <Text style={styles.infoText}>
// // // // //                           Total classes:{" "}
// // // // //                           {Number(requestedDurationWeeks) *
// // // // //                             Number(requestedClassesPerWeek)}
// // // // //                         </Text>

// // // // //                         {hasStandardPlan && (
// // // // //                           <Text
// // // // //                             style={{
// // // // //                               color:
// // // // //                                 Number(requestedDurationWeeks) *
// // // // //                                   Number(requestedClassesPerWeek) ===
// // // // //                                 originalTotalClasses
// // // // //                                   ? "#15803D"
// // // // //                                   : "#B45309",
// // // // //                               fontWeight: "700",
// // // // //                               fontSize: 12,
// // // // //                               marginTop: 7,
// // // // //                             }}
// // // // //                           >
// // // // //                             {Number(requestedDurationWeeks) *
// // // // //                               Number(requestedClassesPerWeek) ===
// // // // //                             originalTotalClasses
// // // // //                               ? "Total classes match the original plan."
// // // // //                               : `Original total is ${originalTotalClasses} classes.`}
// // // // //                           </Text>
// // // // //                         )}
// // // // //                       </View>
// // // // //                     )}

// // // // //                   <Text style={styles.fieldLabel}>
// // // // //                     Preferred Start Date
// // // // //                   </Text>

// // // // //                   <TextInput
// // // // //                     style={styles.textInput}
// // // // //                     placeholder="YYYY-MM-DD"
// // // // //                     placeholderTextColor="#94A3B8"
// // // // //                     value={planStartDate}
// // // // //                     onChangeText={setPlanStartDate}
// // // // //                     editable={!requestLoading}
// // // // //                     autoCapitalize="none"
// // // // //                   />

// // // // //                   <Text style={styles.helperText}>
// // // // //                     Example: 2026-11-15. This date cannot be in the past.
// // // // //                   </Text>
// // // // //                 </View>
// // // // //               )}

// // // // //               {/* SUBMIT */}

// // // // //               <TouchableOpacity
// // // // //                 style={[
// // // // //                   styles.submitButton,
// // // // //                   requestLoading && { opacity: 0.6 },
// // // // //                 ]}
// // // // //                 disabled={requestLoading}
// // // // //                 onPress={sendRequest}
// // // // //               >
// // // // //                 {requestLoading ? (
// // // // //                   <ActivityIndicator color="#FFFFFF" />
// // // // //                 ) : (
// // // // //                   <>
// // // // //                     <Icon
// // // // //                       name="send"
// // // // //                       size={18}
// // // // //                       color="#FFFFFF"
// // // // //                     />
// // // // //                     <Text style={styles.submitButtonText}>
// // // // //                       Send Request to {selectedTutors.length} Tutor(s)
// // // // //                     </Text>
// // // // //                   </>
// // // // //                 )}
// // // // //               </TouchableOpacity>

// // // // //               <TouchableOpacity
// // // // //                 style={styles.cancelButton}
// // // // //                 disabled={requestLoading}
// // // // //                 onPress={closeRequestModal}
// // // // //               >
// // // // //                 <Text style={styles.cancelButtonText}>
// // // // //                   Cancel
// // // // //                 </Text>
// // // // //               </TouchableOpacity>
// // // // //             </ScrollView>
// // // // //           </View>
// // // // //         </View>
// // // // //       </Modal>
// // // // //     </SafeAreaView>
// // // // //   );
// // // // // };

// // // // // // =====================================================
// // // // // // STYLES
// // // // // // =====================================================

// // // // // const styles = StyleSheet.create({
// // // // //   container: {
// // // // //     flex: 1,
// // // // //     backgroundColor: "#F8FAFC",
// // // // //   },

// // // // //   topBar: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     justifyContent: "space-between",
// // // // //     paddingHorizontal: 16,
// // // // //     paddingVertical: 12,
// // // // //     backgroundColor: "#FFFFFF",
// // // // //     borderBottomWidth: 1,
// // // // //     borderBottomColor: "#F1F5F9",
// // // // //   },

// // // // //   backButton: {
// // // // //     width: 40,
// // // // //     height: 40,
// // // // //     borderRadius: 20,
// // // // //     backgroundColor: "#F1F5F9",
// // // // //     alignItems: "center",
// // // // //     justifyContent: "center",
// // // // //   },

// // // // //   headerSubtitle: {
// // // // //     fontSize: 11,
// // // // //     color: "#64748B",
// // // // //     fontWeight: "600",
// // // // //   },

// // // // //   headerTitle: {
// // // // //     fontSize: 16,
// // // // //     color: "#0F172A",
// // // // //     fontWeight: "700",
// // // // //     marginTop: 3,
// // // // //   },

// // // // //   searchContainer: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     backgroundColor: "#FFFFFF",
// // // // //     borderRadius: 12,
// // // // //     marginHorizontal: 16,
// // // // //     marginTop: 12,
// // // // //     marginBottom: 8,
// // // // //     paddingHorizontal: 14,
// // // // //     height: 46,
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#E2E8F0",
// // // // //   },

// // // // //   searchInput: {
// // // // //     flex: 1,
// // // // //     marginLeft: 10,
// // // // //     fontSize: 14,
// // // // //     color: "#0F172A",
// // // // //   },

// // // // //   sortSection: {
// // // // //     paddingHorizontal: 13,
// // // // //     paddingBottom: 12,
// // // // //   },

// // // // //   sortLabel: {
// // // // //     fontSize: 13,
// // // // //     fontWeight: "700",
// // // // //     color: "#334155",
// // // // //     marginBottom: 8,
// // // // //   },

// // // // //   sortRow: {
// // // // //     flexDirection: "row",
// // // // //     justifyContent: "space-between",
// // // // //   },

// // // // //   sortButton: {
// // // // //     flex: 1,
// // // // //     marginHorizontal: 3,
// // // // //     height: 37,
// // // // //     borderRadius: 20,
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#CBD5E1",
// // // // //     backgroundColor: "#F1F5F9",
// // // // //     alignItems: "center",
// // // // //     justifyContent: "center",
// // // // //   },

// // // // //   sortButtonActive: {
// // // // //     backgroundColor: PRIMARY_COLOR,
// // // // //     borderColor: PRIMARY_COLOR,
// // // // //   },

// // // // //   sortButtonText: {
// // // // //     color: "#475569",
// // // // //     fontSize: 11,
// // // // //     fontWeight: "600",
// // // // //   },

// // // // //   sortButtonTextActive: {
// // // // //     color: "#FFFFFF",
// // // // //   },

// // // // //   selectionBar: {
// // // // //     marginHorizontal: 16,
// // // // //     marginBottom: 10,
// // // // //     padding: 10,
// // // // //     backgroundColor: "#FFFFFF",
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#D1FAE5",
// // // // //     borderRadius: 12,
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //   },

// // // // //   selectionTitle: {
// // // // //     color: "#0F172A",
// // // // //     fontWeight: "700",
// // // // //     fontSize: 13,
// // // // //   },

// // // // //   clearButton: {
// // // // //     width: 36,
// // // // //     height: 36,
// // // // //     backgroundColor: "#F1F5F9",
// // // // //     borderRadius: 18,
// // // // //     alignItems: "center",
// // // // //     justifyContent: "center",
// // // // //     marginHorizontal: 5,
// // // // //   },

// // // // //   continueButton: {
// // // // //     flexDirection: "row",
// // // // //     backgroundColor: PRIMARY_COLOR,
// // // // //     height: 36,
// // // // //     paddingHorizontal: 11,
// // // // //     borderRadius: 9,
// // // // //     alignItems: "center",
// // // // //     justifyContent: "center",
// // // // //   },

// // // // //   continueText: {
// // // // //     color: "#FFFFFF",
// // // // //     fontSize: 12,
// // // // //     fontWeight: "700",
// // // // //     marginRight: 5,
// // // // //   },

// // // // //   centerContainer: {
// // // // //     flex: 1,
// // // // //     justifyContent: "center",
// // // // //     alignItems: "center",
// // // // //     gap: 12,
// // // // //   },

// // // // //   listContent: {
// // // // //     paddingHorizontal: 16,
// // // // //     paddingBottom: 40,
// // // // //   },

// // // // //   card: {
// // // // //     backgroundColor: "#FFFFFF",
// // // // //     borderRadius: 16,
// // // // //     padding: 15,
// // // // //     marginBottom: 15,
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#E2E8F0",
// // // // //     elevation: 2,
// // // // //   },

// // // // //   cardSelected: {
// // // // //     borderColor: PRIMARY_COLOR,
// // // // //     borderWidth: 2,
// // // // //   },

// // // // //   cardHeader: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //   },

// // // // //   avatar: {
// // // // //     width: 44,
// // // // //     height: 44,
// // // // //     borderRadius: 22,
// // // // //     backgroundColor: "#E0F2FE",
// // // // //     alignItems: "center",
// // // // //     justifyContent: "center",
// // // // //   },

// // // // //   avatarText: {
// // // // //     fontSize: 18,
// // // // //     fontWeight: "700",
// // // // //     color: PRIMARY_COLOR,
// // // // //   },

// // // // //   tutorName: {
// // // // //     fontSize: 16,
// // // // //     fontWeight: "700",
// // // // //     color: "#0F172A",
// // // // //   },

// // // // //   ratingRow: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     marginTop: 3,
// // // // //     gap: 4,
// // // // //   },

// // // // //   ratingText: {
// // // // //     fontSize: 13,
// // // // //     fontWeight: "700",
// // // // //     color: "#0F172A",
// // // // //   },

// // // // //   infoRow: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     marginTop: 9,
// // // // //   },

// // // // //   infoText: {
// // // // //     fontSize: 12,
// // // // //     color: "#475569",
// // // // //     marginLeft: 7,
// // // // //     flex: 1,
// // // // //   },

// // // // //   feeText: {
// // // // //     color: PRIMARY_COLOR,
// // // // //     fontSize: 13,
// // // // //     fontWeight: "700",
// // // // //     marginLeft: 7,
// // // // //   },

// // // // //   extraSection: {
// // // // //     marginTop: 12,
// // // // //     padding: 11,
// // // // //     backgroundColor: "#F8FAFC",
// // // // //     borderRadius: 11,
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#E2E8F0",
// // // // //   },

// // // // //   sectionHeading: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     marginBottom: 8,
// // // // //   },

// // // // //   sectionTitle: {
// // // // //     fontSize: 13,
// // // // //     fontWeight: "700",
// // // // //     color: "#334155",
// // // // //     marginLeft: 7,
// // // // //   },

// // // // //   teacherItem: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "flex-start",
// // // // //     borderTopWidth: 1,
// // // // //     borderTopColor: "#E2E8F0",
// // // // //     paddingVertical: 8,
// // // // //   },

// // // // //   teacherName: {
// // // // //     fontSize: 13,
// // // // //     color: "#0F172A",
// // // // //     fontWeight: "700",
// // // // //   },

// // // // //   smallText: {
// // // // //     fontSize: 11,
// // // // //     color: "#64748B",
// // // // //     marginTop: 3,
// // // // //   },

// // // // //   mutedText: {
// // // // //     fontSize: 11,
// // // // //     color: "#64748B",
// // // // //     marginTop: 3,
// // // // //   },

// // // // //   chipContainer: {
// // // // //     flexDirection: "row",
// // // // //     flexWrap: "wrap",
// // // // //     gap: 7,
// // // // //   },

// // // // //   chip: {
// // // // //     backgroundColor: "#E0F2FE",
// // // // //     paddingHorizontal: 10,
// // // // //     paddingVertical: 7,
// // // // //     borderRadius: 8,
// // // // //     alignItems: "center",
// // // // //     justifyContent: "center",
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#BAE6FD",
// // // // //   },

// // // // //   chipActive: {
// // // // //     backgroundColor: "#E8F5F2",
// // // // //     borderColor: PRIMARY_COLOR,
// // // // //   },

// // // // //   chipText: {
// // // // //     color: "#075985",
// // // // //     fontSize: 12,
// // // // //     fontWeight: "600",
// // // // //   },

// // // // //   chipTextActive: {
// // // // //     color: PRIMARY_COLOR,
// // // // //   },

// // // // //   labBadge: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     padding: 9,
// // // // //     borderRadius: 8,
// // // // //   },

// // // // //   slotCard: {
// // // // //     marginTop: 12,
// // // // //     padding: 12,
// // // // //     borderWidth: 1,
// // // // //     borderRadius: 11,
// // // // //   },

// // // // //   warningText: {
// // // // //     color: "#B45309",
// // // // //     fontSize: 11,
// // // // //     marginTop: 8,
// // // // //   },

// // // // //   mainButton: {
// // // // //     backgroundColor: PRIMARY_COLOR,
// // // // //     height: 44,
// // // // //     borderRadius: 10,
// // // // //     flexDirection: "row",
// // // // //     justifyContent: "center",
// // // // //     alignItems: "center",
// // // // //     marginTop: 13,
// // // // //   },

// // // // //   mainButtonText: {
// // // // //     color: "#FFFFFF",
// // // // //     fontWeight: "700",
// // // // //     fontSize: 13,
// // // // //     marginLeft: 7,
// // // // //   },

// // // // //   emptyContainer: {
// // // // //     alignItems: "center",
// // // // //     paddingVertical: 50,
// // // // //   },

// // // // //   emptyTitle: {
// // // // //     fontSize: 16,
// // // // //     fontWeight: "700",
// // // // //     color: "#0F172A",
// // // // //     marginTop: 12,
// // // // //   },

// // // // //   modalOverlay: {
// // // // //     flex: 1,
// // // // //     backgroundColor: "rgba(15,23,42,0.55)",
// // // // //     justifyContent: "center",
// // // // //     padding: 16,
// // // // //   },

// // // // //   modalCard: {
// // // // //     backgroundColor: "#FFFFFF",
// // // // //     borderRadius: 18,
// // // // //     maxHeight: "92%",
// // // // //     overflow: "hidden",
// // // // //   },

// // // // //   modalHeader: {
// // // // //     flexDirection: "row",
// // // // //     justifyContent: "space-between",
// // // // //     alignItems: "center",
// // // // //     padding: 17,
// // // // //     borderBottomWidth: 1,
// // // // //     borderBottomColor: "#E2E8F0",
// // // // //   },

// // // // //   modalTitle: {
// // // // //     fontSize: 18,
// // // // //     fontWeight: "700",
// // // // //     color: "#0F172A",
// // // // //   },

// // // // //   modalBody: {
// // // // //     padding: 17,
// // // // //     paddingBottom: 25,
// // // // //   },

// // // // //   selectedTutorRow: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     padding: 11,
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#E2E8F0",
// // // // //     borderRadius: 9,
// // // // //     backgroundColor: "#F8FAFC",
// // // // //     marginBottom: 7,
// // // // //   },

// // // // //   summaryCard: {
// // // // //     padding: 12,
// // // // //     borderRadius: 10,
// // // // //     backgroundColor: "#F8FAFC",
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#E2E8F0",
// // // // //     marginVertical: 12,
// // // // //   },

// // // // //   fieldLabel: {
// // // // //     fontSize: 13,
// // // // //     color: "#334155",
// // // // //     fontWeight: "700",
// // // // //     marginTop: 12,
// // // // //     marginBottom: 8,
// // // // //   },

// // // // //   notice: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "flex-start",
// // // // //     padding: 11,
// // // // //     borderRadius: 9,
// // // // //     backgroundColor: "#F0FDFA",
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#CCFBF1",
// // // // //     marginVertical: 12,
// // // // //   },

// // // // //   noticeText: {
// // // // //     flex: 1,
// // // // //     marginLeft: 8,
// // // // //     fontSize: 12,
// // // // //     lineHeight: 18,
// // // // //     color: "#115E59",
// // // // //   },

// // // // //   successNotice: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "flex-start",
// // // // //     backgroundColor: "#DCFCE7",
// // // // //     padding: 11,
// // // // //     borderRadius: 9,
// // // // //     marginBottom: 12,
// // // // //   },

// // // // //   successNoticeText: {
// // // // //     flex: 1,
// // // // //     marginLeft: 8,
// // // // //     fontSize: 12,
// // // // //     color: "#166534",
// // // // //     lineHeight: 17,
// // // // //   },

// // // // //   helperText: {
// // // // //     fontSize: 11,
// // // // //     color: "#64748B",
// // // // //     lineHeight: 17,
// // // // //     marginBottom: 10,
// // // // //   },

// // // // //   segmentedControl: {
// // // // //     flexDirection: "row",
// // // // //     backgroundColor: "#F1F5F9",
// // // // //     borderRadius: 10,
// // // // //     padding: 3,
// // // // //     marginVertical: 9,
// // // // //   },

// // // // //   segmentButton: {
// // // // //     flex: 1,
// // // // //     paddingVertical: 11,
// // // // //     alignItems: "center",
// // // // //     borderRadius: 8,
// // // // //   },

// // // // //   segmentButtonActive: {
// // // // //     backgroundColor: "#FFFFFF",
// // // // //     elevation: 2,
// // // // //   },

// // // // //   segmentText: {
// // // // //     color: "#64748B",
// // // // //     fontSize: 13,
// // // // //     fontWeight: "600",
// // // // //   },

// // // // //   segmentTextActive: {
// // // // //     color: PRIMARY_COLOR,
// // // // //     fontWeight: "700",
// // // // //   },

// // // // //   durationSection: {
// // // // //     marginTop: 5,
// // // // //     marginBottom: 12,
// // // // //   },

// // // // //   textInput: {
// // // // //     height: 45,
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#CBD5E1",
// // // // //     borderRadius: 9,
// // // // //     paddingHorizontal: 12,
// // // // //     fontSize: 14,
// // // // //     color: "#0F172A",
// // // // //     marginBottom: 10,
// // // // //     backgroundColor: "#FFFFFF",
// // // // //   },

// // // // //   submitButton: {
// // // // //     backgroundColor: PRIMARY_COLOR,
// // // // //     minHeight: 47,
// // // // //     borderRadius: 10,
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     justifyContent: "center",
// // // // //     marginTop: 16,
// // // // //     gap: 8,
// // // // //   },

// // // // //   submitButtonText: {
// // // // //     color: "#FFFFFF",
// // // // //     fontWeight: "700",
// // // // //     fontSize: 13,
// // // // //   },

// // // // //   cancelButton: {
// // // // //     height: 43,
// // // // //     justifyContent: "center",
// // // // //     alignItems: "center",
// // // // //     marginTop: 5,
// // // // //   },

// // // // //   cancelButtonText: {
// // // // //     fontSize: 14,
// // // // //     fontWeight: "600",
// // // // //     color: "#64748B",
// // // // //   },
// // // // // });

// // // // // export default StudentFindTutor;
