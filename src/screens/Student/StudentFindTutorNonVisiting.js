import React, { useEffect, useRef, useState } from "react";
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
import PreviousTutorCard, {
  splitPreviousTutors,
  confirmAddToSchedule,
} from "../../components/PreviousTutorCard";

const PRIMARY_COLOR = colors?.primary || "#249688";

const DURATION_UNITS = ["Days", "Weeks", "Months"];

// Backend accepts: institute | feedback | grade | fee
const SORT_OPTIONS = [
  { key: "institute", label: "Institute" },
  { key: "feedback", label: "Feedback" },
  { key: "grade", label: "Grade" },
  { key: "fee", label: "Payment" },
];

const DEFAULT_EMPTY_MESSAGE =
  "No approved Non-Visiting tutors have an available common slot and LT room for this course.";

// ======================================================
// HELPERS
// ======================================================

const toNumber = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

const parseBoolean = (value) => {
  if (value === true || value === 1) return true;
  if (value === false || value === 0) return false;
  if (typeof value === "string") {
    const v = value.trim().toLowerCase();
    if (v === "true" || v === "1" || v === "yes") return true;
    if (v === "false" || v === "0" || v === "no") return false;
  }
  return null; // unknown / not provided
};

const StudentFindTutorNonVisiting = ({ navigation, route }) => {
  const { courseId, courseName, planType, planWeeks, planClassesPerWeek } = route.params || {};
  const compareState = useCompareSelection();
  const recommendedTutorId = Number(route.params?.recommendedTutorId) || null;
  const recommendedTutorName =
    route.params?.recommendedTutorName || "Recommended tutor";

  // ======================================================
  // STATE
  // ======================================================

  const [tutorsData, setTutorsData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("feedback");
  const [level, setLevel] = useState("Beginner");
  const [emptyMessage, setEmptyMessage] = useState("");
  const [filtersVisible, setFiltersVisible] = useState(false);
  const [filters, setFilters] = useState({minRating: "", minFee: "", maxFee: "", minExperience: "", qualification: "", maxDistance: "", labOnly: false});
  const [draftFilters, setDraftFilters] = useState({minRating: "", minFee: "", maxFee: "", minExperience: "", qualification: "", maxDistance: "", labOnly: false});

  const [selectedTutors, setSelectedTutors] = useState([]);
  const [selectedRequestDay, setSelectedRequestDay] = useState("");
  const [selectedRequestTime, setSelectedRequestTime] = useState("");

  const [requestModal, setRequestModal] = useState(false);
  const [learningMode, setLearningMode] = useState("FullTime");
  const [learningDuration, setLearningDuration] = useState("");
  const [learningDurationUnit, setLearningDurationUnit] = useState("Weeks");

  // Number of weekly slots each tutor must be selected
  // for (1 / 2 / 4 according to the enrolled course
  // plan). Initialized from the previous screen and
  // refreshed from the search API response.
  const [requiredSlots, setRequiredSlots] = useState(
    Number(planClassesPerWeek) > 0 ? Number(planClassesPerWeek) : 1
  );

  const [planTypeState, setPlanTypeState] = useState(planType || "Normal");

  // =====================================
  // ACCELERATED COURSE PLAN
  // =====================================
  const [requestLoading, setRequestLoading] = useState(false);

  // Prevents an older response from overwriting a newer one
  const fetchIdRef = useRef(0);

  // ======================================================
  // FETCH TUTORS
  // ======================================================

  useEffect(() => {
    if (courseId) compareSelectionStore.startSession(Number(courseId));
  }, [courseId]);

  useEffect(() => {
    compareSelectionStore.setLevel(level);
  }, [level]);

  useEffect(() => {
    fetchTutors(sortBy);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sortBy, level]);

  const fetchTutors = async (selectedSort = "feedback") => {
    const myFetchId = ++fetchIdRef.current;
    const isLatest = () => myFetchId === fetchIdRef.current;

    try {
      setLoading(true);

      if (!courseId) {
        Alert.alert("Error", "Course information is missing.");
        navigation.goBack();
        return;
      }

      const token = await AsyncStorage.getItem("token");

      if (!token) {
        Alert.alert(
          "Authentication Error",
          "Your login session has expired. Please login again."
        );
        setTutorsData([]);
        return;
      }

      // Backend only needs courseId + sortBy
      const url =
        `${BASE_URL}/Student/search-non-visiting-tutors` +
        `?courseId=${encodeURIComponent(courseId)}` +
        `&sortBy=${encodeURIComponent(selectedSort)}` +
        `&level=${level}`;

      console.log("SEARCH NON-VISITING TUTORS:", url);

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
      } catch (error) {
        console.log("JSON PARSE ERROR:", error);
        data = { message: responseText || "Invalid server response." };
      }

      console.log("NON-VISITING SEARCH STATUS:", response.status);

      // Ignore outdated responses
      if (!isLatest()) {
        return;
      }

      // ---------------- SUCCESS ----------------
      if (response.ok) {
        const fetchedTutors = Array.isArray(data?.tutors)
          ? data.tutors
          : [];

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
          setRequiredSlots(Number(data.required_slots_per_week));
        }

        if (data?.plan_type) {
          setPlanTypeState(data.plan_type);
        }

        setEmptyMessage("");
        return;
      }

      // ---------------- ERRORS ----------------
      setTutorsData([]);

      // 401: student / token problem
      if (response.status === 401) {
        setEmptyMessage("");
        Alert.alert(
          "Authentication Error",
          data?.message || "Your login session has expired. Please login again."
        );
        return;
      }

      // 404: course not found, student has no schedules,
      // or no tutor / LT room available. Show inside the empty state.
      if (response.status === 404) {
        setEmptyMessage(data?.message || DEFAULT_EMPTY_MESSAGE);
        return;
      }

      // Anything else (500 etc.)
      setEmptyMessage(
        data?.message || "Unable to load available tutors right now."
      );

      Alert.alert("Error", data?.message || "Unable to load available tutors.");
    } catch (error) {
      console.log("FETCH NON-VISITING TUTORS ERROR:", error);

      if (isLatest()) {
        setTutorsData([]);
        setEmptyMessage("Unable to connect to the server.");
        Alert.alert("Error", "Unable to load available tutors.");
      }
    } finally {
      if (isLatest()) {
        setLoading(false);
      }
    }
  };

  // ======================================================
  // SMALL GETTERS
  // ======================================================

  const getInstitute = (item) => item?.institute || "Institute unavailable";
  const getGrade = (item) => item?.grade || "N/A";
  const getHourlyRate = (item) => toNumber(item?.hourly_rate, 0);
  const getRating = (item) => toNumber(item?.average_rating, 0);
  const getReviewCount = (item) => toNumber(item?.total_reviews, 0);
  const getRoomCapacity = (item) => toNumber(item?.lt_room_capacity, 0);
  const getBookedCount = (item) => toNumber(item?.lt_booked_count, 0);
  const getRemainingCapacity = (item) =>
    toNumber(item?.lt_remaining_capacity, 0);

  // ======================================================
  // SELECTION HELPERS
  // ======================================================

  // Tutor selected at all (any slot)
  const isTutorSelected = (tutorId) =>
    selectedTutors.some((t) => Number(t?.tutor_id) === Number(tutorId));

  // All slots currently selected for one tutor
  const getTutorSelectedSlots = (tutorId) => {
    const tutor = selectedTutors.find(
      (t) => Number(t?.tutor_id) === Number(tutorId)
    );

    return tutor?.slots || [];
  };

  // Exact tutor + day + time selected (used for card highlight)
  const isSlotSelected = (item) =>
    getTutorSelectedSlots(item?.tutor_id).some(
      (slot) =>
        String(slot?.day || "").trim() === String(item?.day || "").trim() &&
        String(slot?.time || "").trim() === String(item?.time || "").trim()
    );

  const clearSelectedTutors = () => {
    if (requestLoading) return;
    setSelectedTutors([]);
    setSelectedRequestDay("");
    setSelectedRequestTime("");
  };

  // Removes a tutor and ALL their selected slots
  // (used by the request modal's remove button).
  const removeTutorCompletely = (tutorId) => {
    if (requestLoading) return;

    const remaining = selectedTutors.filter(
      (t) => Number(t?.tutor_id) !== Number(tutorId)
    );

    setSelectedTutors(remaining);

    const firstRemaining = remaining[0]?.slots?.[0];

    setSelectedRequestDay(firstRemaining?.day || "");
    setSelectedRequestTime(firstRemaining?.time || "");
  };

  const toggleTutorSelection = (item) => {
    const tutorId = Number(item?.tutor_id);

    if (!tutorId) {
      Alert.alert("Error", "Invalid tutor selected.");
      return;
    }

    // ---------------- VALIDATE SLOT ----------------
    if (item?.is_available !== true) {
      Alert.alert(
        "Tutor Unavailable",
        item?.availability_message || "This tutor slot is not available."
      );
      return;
    }

    const itemDay = String(item?.day || "").trim();
    const itemTime = String(item?.time || "").trim();

    if (!itemDay || !itemTime) {
      Alert.alert(
        "Invalid Slot",
        "This tutor does not have a valid available day and time."
      );
      return;
    }

    if (isWeeklyDayOff(tutorId, String(item?.day || "").trim(), String(item?.time || "").trim())) {
      Alert.alert("Unavailable", "This is the tutor's weekly day off.");
      return;
    }

    const alreadySelected = isTutorSelected(tutorId);

    // ---------------- REMOVE ONE SLOT ----------------
    if (alreadySelected && isSlotSelected(item)) {
      const remaining = selectedTutors
        .map((t) =>
          Number(t?.tutor_id) === tutorId
            ? {
                ...t,
                slots: (t.slots || []).filter(
                  (slot) =>
                    String(slot.day || "").trim() !== itemDay ||
                    String(slot.time || "").trim() !== itemTime
                ),
              }
            : t
        )
        .filter((t) => (t.slots || []).length > 0);

      setSelectedTutors(remaining);

      const firstRemaining = remaining[0]?.slots?.[0];

      setSelectedRequestDay(firstRemaining?.day || "");
      setSelectedRequestTime(firstRemaining?.time || "");

      if (remaining.length === 0) {
        setRequestModal(false);
      }

      return;
    }

    // ---------------- ADD ANOTHER SLOT (PLAN LIMIT) ----------------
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
        previous.map((t) =>
          Number(t?.tutor_id) === tutorId
            ? {
                ...t,
                slots: [
                  ...(t.slots || []),
                  { day: itemDay, time: itemTime, in_my_schedule: item?.in_my_schedule !== false },
                ],
              }
            : t
        )
      );

      return;
    }

    // ---------------- ADD ----------------
    const tutorObject = {
      tutor_id: tutorId,
      tutor_name: item?.tutor_name || "Tutor",
      location: item?.location || "",
      qualification: item?.qualification || "",
      experience: item?.experience ?? "",
      teaching_mode: item?.teaching_mode || "Non-Visiting",
      course_id: item?.course_id ?? Number(courseId),
      institute: item?.institute || "",
      grade: item?.grade || "",
      lab_completed: item?.lab_completed ?? null,
      previous_teachers: Array.isArray(item?.previous_teachers)
        ? item.previous_teachers
        : [],
      programming_languages: Array.isArray(item?.programming_languages)
        ? item.programming_languages
        : [],
      hourly_rate: item?.hourly_rate ?? 0,
      average_rating: item?.average_rating ?? 0,
      total_reviews: item?.total_reviews ?? 0,
      lt_room_id: item?.lt_room_id ?? null,
      lt_room_name: item?.lt_room_name || "",
      lt_room_capacity: item?.lt_room_capacity ?? 0,
      lt_booked_count: item?.lt_booked_count ?? 0,
      lt_remaining_capacity: item?.lt_remaining_capacity ?? 0,

      // ALL weekly slots selected for this tutor.
      // More slots are added by tapping other slot cards.
      slots: [{ day: itemDay, time: itemTime, in_my_schedule: item?.in_my_schedule !== false }],

      day: itemDay,
      time: itemTime,
      is_available: true,
      availability_message: item?.availability_message || "Available",
    };

    setSelectedTutors((previous) => [...previous, tutorObject]);
    setSelectedRequestDay(itemDay);
    setSelectedRequestTime(itemTime);
  };

  // ======================================================
  // MODAL HELPERS
  // ======================================================


  const resetLearningFields = () => {
    setLearningMode("FullTime");
    setLearningDuration("");
    setLearningDurationUnit("Weeks");

  };

  const openRequestModal = () => {
    if (selectedTutors.length === 0) {
      Alert.alert("Select Tutor", "Please select at least one tutor.");
      return;
    }

    const invalidTutor = selectedTutors.find(
      (tutor) =>
        !tutor?.tutor_id ||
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
        `Your plan requires exactly ${requiredSlots} slot(s) per week for ${invalidTutor?.tutor_name || "each tutor"}. Currently selected: ${(invalidTutor?.slots || []).length}.`
      );
      return;
    }

    resetLearningFields();
    setRequestModal(true);
  };

  const closeRequestModal = () => {
    if (requestLoading) return;

    setRequestModal(false);
    resetLearningFields();
  };

  // ======================================================
  // SEND REQUEST
  // ======================================================

  
const sendRequest = async () => {
  if (requestLoading) return;

  try {
    // =====================================
    // STEP 1: BASIC VALIDATION
    // =====================================

    if (!selectedTutors.length) {
      Alert.alert("Validation Error", "Please select at least one tutor.");
      return;
    }

    if (!courseId) {
      Alert.alert("Validation Error", "Course is not selected.");
      return;
    }

    if (!selectedRequestDay || !selectedRequestTime) {
      Alert.alert("Validation Error", "Please select a valid day and time.");
      return;
    }

    // Each tutor must carry exactly the number of
    // weekly slots required by the enrolled plan.

    const invalidSlotTutor = selectedTutors.find(
      (tutor) =>
        !Array.isArray(tutor.slots) ||
        tutor.slots.length !== requiredSlots ||
        tutor.slots.some(
          (slot) =>
            !String(slot?.day || "").trim() ||
            !String(slot?.time || "").trim()
        )
    );

    if (invalidSlotTutor) {
      Alert.alert(
        "Validation Error",
        `Exactly ${requiredSlots} slot(s) per week are required for ${invalidSlotTutor?.tutor_name || "a selected tutor"}.`
      );
      return;
    }

    if (!learningMode) {
      Alert.alert("Validation Error", "Learning mode is required.");
      return;
    }

    // =====================================
    // STEP 2: LEARNING MODE VALIDATION
    // =====================================

    let durationValue = null;
    let durationUnitValue = null;

    if (learningMode === "SpecificTime") {
      const duration = Number(learningDuration);

      if (
        !String(learningDuration).trim() ||
        !Number.isFinite(duration) ||
        duration <= 0
      ) {
        Alert.alert(
          "Validation Error",
          "Please enter a valid learning duration."
        );
        return;
      }

      if (!DURATION_UNITS.includes(learningDurationUnit)) {
        Alert.alert("Validation Error", "Please select a valid duration unit.");
        return;
      }

      durationValue = duration;
      durationUnitValue = learningDurationUnit;
    }

    // =====================================
    // STEP 3: VALIDATE TUTOR IDS
    // =====================================

    const tutorIds = [
      ...new Set(
        selectedTutors
          .map((tutor) => Number(tutor.tutor_id))
          .filter((id) => Number.isInteger(id) && id > 0)
      ),
    ];

    if (!tutorIds.length) {
      Alert.alert("Validation Error", "No valid tutor was selected.");
      return;
    }

    // The backend uses the plan saved at course enrollment.

    if (!(await confirmAddToSchedule(selectedTutors))) return;

    // =====================================
    // STEP 5: CREATE BACKEND REQUEST BODY
    // =====================================

    const requestBody = {
      course_id: Number(courseId),
      level,
      tutor_requests: selectedTutors.map((tutor) => ({
        tutor_id: Number(tutor.tutor_id),

        // Primary slot = first selected slot
        day: String(tutor.slots[0].day).trim(),
        time: String(tutor.slots[0].time).trim(),

        // ALL weekly slots selected for this tutor
        slots: (tutor.slots || []).map((slot) => ({
          day: String(slot.day).trim(),
          time: String(slot.time).trim(),
        })),

        // Only previous tutors offer slots outside the schedule.
        add_to_schedule: (tutor.slots || []).some(
          (slot) => slot.in_my_schedule === false
        ),
      })),

      learning_mode: learningMode,

      learning_duration: durationValue,

      learning_duration_unit: durationUnitValue,

    };

    console.log(
      "CREATE TUTOR REQUEST BODY:",
      JSON.stringify(requestBody, null, 2)
    );

    // =====================================
    // STEP 6: AUTHENTICATION
    // =====================================

    const token = await AsyncStorage.getItem("token");

    if (!token) {
      Alert.alert(
        "Authentication Error",
        "Your login session has expired. Please login again."
      );
      return;
    }

    // =====================================
    // STEP 7: SEND REQUEST
    // =====================================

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
      data = responseText ? JSON.parse(responseText) : {};
    } catch (error) {
      data = {
        message: responseText || "Invalid server response.",
      };
    }

    console.log("CREATE REQUEST STATUS:", response.status);
    console.log("CREATE REQUEST RESPONSE:", data);

    // =====================================
    // STEP 8: SUCCESS RESPONSE
    // =====================================

    if (response.ok && data?.success !== false) {
      const totalTutors = data?.total_tutors ?? tutorIds.length;

      setRequestModal(false);

      setSelectedTutors([]);
      setSelectedRequestDay("");
      setSelectedRequestTime("");

      resetLearningFields();

      let successMessage =
        data?.message || "Tutor request created successfully.";

      successMessage += `\n\nRequest Group ID: ${
        data?.request_group_id ?? "N/A"
      }`;

      successMessage += `\nRequest ID: ${
        data?.request_id ?? "N/A"
      }`;

      successMessage += `\n\nTotal Tutors: ${totalTutors}`;

      successMessage += `\n\nCourse Plan: ${
        data?.plan_type || planType
      }`;

      successMessage += `\nOriginal Duration: ${
        data?.original_duration_weeks ?? "N/A"
      } weeks`;

      successMessage += `\nOriginal Classes Per Week: ${
        data?.original_classes_per_week ?? "N/A"
      }`;

      successMessage += `\nRequested Duration: ${
        data?.requested_duration_weeks ?? "N/A"
      } weeks`;

      successMessage += `\nRequested Classes Per Week: ${
        data?.requested_classes_per_week ?? "N/A"
      }`;

      successMessage += `\nTotal Classes: ${
        data?.total_classes ?? "N/A"
      }`;

      successMessage += `\n\nStart Date: ${
        data?.start_date ?? "N/A"
      }`;

      if (data?.current_tutor_id) {
        successMessage += `\n\nFirst Tutor ID: ${data.current_tutor_id}`;
      }

      if (data?.response_deadline) {
        successMessage += "\nFirst tutor has 2 minutes to accept.";
      }

      Alert.alert(
        "Request Sent Successfully",
        successMessage,
        [
          {
            text: "OK",
            onPress: () => {
              fetchTutors(sortBy);
            },
          },
        ]
      );

      return;
    }

    // =====================================
    // STEP 9: BACKEND VALIDATION ERRORS
    // =====================================

    const serverMessage =
      data?.message ||
      data?.error ||
      data?.title ||
      data?.detail ||
      `Server returned HTTP ${response.status}.`;

    let additionalMessage = "";

    if (data?.request_group_id) {
      additionalMessage +=
        `\n\nRequest Group ID: ${data.request_group_id}`;
    }

    if (data?.original_total_classes != null) {
      additionalMessage +=
        `\n\nOriginal Total Classes: ${data.original_total_classes}`;
    }

    if (data?.requested_total_classes != null) {
      additionalMessage +=
        `\nRequested Total Classes: ${data.requested_total_classes}`;
    }

    if (
      Array.isArray(data?.missing_tutor_ids) &&
      data.missing_tutor_ids.length > 0
    ) {
      additionalMessage +=
        `\n\nMissing Tutor IDs: ${data.missing_tutor_ids.join(", ")}`;
    }

    if (data?.error) {
      additionalMessage += `\n\nDetails: ${data.error}`;
    }

    Alert.alert(
      `Request Failed (${response.status})`,
      `${serverMessage}${additionalMessage}`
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


  // ======================================================
  // FLATTEN BACKEND RESPONSE
  //
  // Backend: one object per tutor with common_slots[].
  // Backend already keeps only tutors having at least one
  // available slot, but it can also return non-available
  // slots (reschedule/preschedule), so only is_available
  // slots are shown. Backend sort order is preserved.
  // ======================================================

  const flattenedTutors = tutorsData.flatMap((tutor) => {
    const slots = Array.isArray(tutor?.common_slots) ? tutor.common_slots : [];

    return slots
      .filter(
        (slot) =>
          slot?.is_available === true &&
          String(slot?.day || "").trim() !== "" &&
          String(slot?.time || "").trim() !== ""
      )
      .map((slot, index) => {
        const day = String(slot.day).trim();
        const time = String(slot.time).trim();

        return {
          id: `${tutor.tutor_id}-${day}-${time}-${
            slot.lt_room_id ?? "room"
          }-${index}`,

          // TUTOR
          tutor_id: tutor?.tutor_id,
          tutor_name: tutor?.tutor_name || "Tutor",
          location: tutor?.location || "",
          qualification: tutor?.qualification || "",
          experience: tutor?.experience ?? "",
          teaching_mode: tutor?.teaching_mode || "Non-Visiting",

          // COURSE
          course_id: tutor?.course_id ?? Number(courseId),
          institute: tutor?.institute || "",
          grade: tutor?.grade || "",
          lab_completed: tutor?.lab_completed ?? null,
          previous_teachers: Array.isArray(tutor?.previous_teachers)
            ? tutor.previous_teachers
            : [],
          programming_languages: Array.isArray(tutor?.programming_languages)
            ? tutor.programming_languages
            : [],

          // PAYMENT / FEEDBACK
          hourly_rate: tutor?.hourly_rate ?? 0,
          average_rating: tutor?.average_rating ?? 0,
          total_reviews: tutor?.total_reviews ?? 0,

          // PREVIOUS TUTOR
          is_previous_tutor: tutor?.is_previous_tutor === true,
          my_rating: tutor?.my_rating,
          my_rated_course: tutor?.my_rated_course,
          recommended_by: tutor?.recommended_by || [],
          distance_km: tutor?.distance_km,

          // SLOT
          in_my_schedule: slot?.in_my_schedule !== false,
          day,
          time,
          is_available: true,
          availability_message: slot?.availability_message || "Available",

          // LT ROOM
          lt_room_id: slot?.lt_room_id ?? null,
          lt_room_name: slot?.lt_room_name || "LT Room",
          lt_room_capacity: slot?.lt_room_capacity ?? 0,
          lt_booked_count: slot?.lt_booked_count ?? 0,
          lt_remaining_capacity: slot?.lt_remaining_capacity ?? 0,
        };
      });
  });

  // ======================================================
  // SEARCH FILTER
  // Supports tutor name, previous teacher name,
  // institute, qualification, programming language,
  // previous teacher institute and study year.
  // ======================================================

  const searchText = String(search || "").trim().toLowerCase();

  const filteredTutors = flattenedTutors.filter((item) => {
    const tutorName = String(item?.tutor_name || "").toLowerCase();
    const institute = String(item?.institute || "").toLowerCase();
    const qualification = String(item?.qualification || "").toLowerCase();

    const languages = (
      Array.isArray(item?.programming_languages)
        ? item.programming_languages
        : []
    )
      .map((language) => String(language?.language_name || "").toLowerCase())
      .join(" ");

    const previousTeachers = Array.isArray(item?.previous_teachers)
      ? item.previous_teachers
      : [];

    const previousTeacherMatches = previousTeachers.some((teacher) => {
      const teacherName = String(teacher?.teacher_name || "").toLowerCase();
      const teacherInstitute = String(teacher?.institute || "").toLowerCase();
      const studyYear = String(teacher?.study_year || "").toLowerCase();
      const description = String(teacher?.description || "").toLowerCase();

      return (
        teacherName.includes(searchText) ||
        teacherInstitute.includes(searchText) ||
        studyYear.includes(searchText) ||
        description.includes(searchText)
      );
    });

    const matchesSearch = !searchText || tutorName.includes(searchText) || institute.includes(searchText) || qualification.includes(searchText) || languages.includes(searchText) || previousTeacherMatches;
    const numberOrNull = (value) => value === "" ? null : Number(value);
    const minRating = numberOrNull(filters.minRating);
    const minFee = numberOrNull(filters.minFee);
    const maxFee = numberOrNull(filters.maxFee);
    const minExperience = numberOrNull(filters.minExperience);
    const maxDistance = numberOrNull(filters.maxDistance);
    const ratingValue = toNumber(item?.average_rating, 0);
    const feeValue = toNumber(item?.hourly_rate, 0);
    const experienceValue = Number.parseFloat(String(item?.experience ?? item?.experience_years ?? "").replace(",", "."));
    const distanceValue = item?.distance_km == null ? null : toNumber(item.distance_km, null);
    const qualificationQuery = String(filters.qualification || "").trim().toLowerCase();
    const matchesQualification = !qualificationQuery || qualification.includes(qualificationQuery);
    const matchesLab = !filters.labOnly || parseBoolean(item?.lab_completed) === true;
    return matchesSearch && matchesQualification && matchesLab &&
      (minRating == null || ratingValue >= minRating) &&
      (minFee == null || feeValue >= minFee) &&
      (maxFee == null || feeValue <= maxFee) &&
      (minExperience == null || experienceValue >= minExperience) &&
      (maxDistance == null || (distanceValue != null && distanceValue <= maxDistance));
  });

  const { previous: previousTutors, others: otherTutors } =
    splitPreviousTutors(filteredTutors);

  const compareSelectedBookingTutors = () => {
    if (selectedTutors.length < 2) {
      Alert.alert("Select at least two tutors", "Select two tutor slots first, then tap Compare.");
      return;
    }
    const count = compareSelectionStore.replaceSelection(selectedTutors, Number(courseId));
    if (selectedTutors.length > 3) Alert.alert("Compare limit", `Comparing the first ${count} selected tutors (maximum 3).`);
    navigation.navigate("CompareTutors");
  };

  const toggleCompare = (item) => {
    const tutorId = Number(item?.tutor_id ?? item?.tutorId ?? item?.id);
    if (!Number.isInteger(tutorId) || tutorId <= 0) return;
    const result = compareSelectionStore.toggle(tutorId, {
      ...item,
      tutorId,
      tutorName: item?.tutor_name ?? item?.tutorName ?? item?.name,
    });
    if (result === CompareToggleResult.LIMIT_REACHED) {
      Alert.alert("Compare limit reached", "You can compare up to 3 tutors. Remove one before adding another.");
    }
  };

  const openCompareScreen = () => {
    if (compareState.tutorIds.length < 2) {
      Alert.alert("Select more tutors", "Select at least 2 tutors to compare them side by side.");
      return;
    }
    navigation.navigate("CompareTutors");
  };

  // ======================================================
  // SORT BUTTON
  // ======================================================

  const renderSortButton = (option) => {
    const active = sortBy === option.key;

    return (
      <TouchableOpacity
        key={option.key}
        activeOpacity={0.8}
        style={[styles.sortButton, active && styles.sortButtonActive]}
        onPress={() => {
          if (sortBy === option.key) return;
          setSortBy(option.key);
        }}
      >
        <Text
          style={[styles.sortButtonText, active && styles.sortButtonTextActive]}
        >
          {option.label}
        </Text>
      </TouchableOpacity>
    );
  };

  // ======================================================
  // RENDER TUTOR
  // ======================================================

  const renderTutor = ({ item }) => {
    const selected = isSlotSelected(item);
    const recommended =
      Number(item?.tutor_id) === Number(recommendedTutorId);

    const tutorSelected = isTutorSelected(item?.tutor_id);

    const tutorSelectedSlots = getTutorSelectedSlots(item?.tutor_id);

    const rating = getRating(item);
    const reviews = getReviewCount(item);
    const institute = getInstitute(item);
    const grade = getGrade(item);
    const hourlyRate = getHourlyRate(item);
    const roomCapacity = getRoomCapacity(item);
    const bookedCount = getBookedCount(item);
    const remainingCapacity = getRemainingCapacity(item);

    const labCompleted = parseBoolean(item?.lab_completed);
    const languages = Array.isArray(item?.programming_languages)
      ? item.programming_languages
      : [];
    const previousTeachers = Array.isArray(item?.previous_teachers)
      ? item.previous_teachers
      : [];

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

        {/* HEADER */}
        <View style={styles.cardHeader}>
          <View style={styles.avatarContainer}>
            <Text style={styles.avatarText}>
              {item?.tutor_name ? item.tutor_name.charAt(0).toUpperCase() : "T"}
            </Text>
          </View>

          <View style={styles.headerInfo}>
            <Text style={styles.tutorName} numberOfLines={1}>
              {item?.tutor_name || "Tutor"}
            </Text>

            <View style={styles.ratingRow}>
              <Icon name="star" size={16} color="#F59E0B" />
              <Text style={styles.ratingVal}>{rating.toFixed(1)}</Text>
              <Text style={styles.reviewCount}>({reviews} reviews)</Text>
            </View>
            <RecommendedByLine list={item?.recommended_by} courseName={courseName} />
          </View>

          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <FavouriteHeartButton
              tutorId={item?.tutor_id}
              tutorName={item?.tutor_name}
            />
            <View style={[styles.checkbox, selected && styles.checkboxSelected]}>
              {selected && <Icon name="check" size={18} color="#FFFFFF" />}
            </View>
          </View>
        </View>

        <TouchableOpacity
          onPress={() => toggleCompare(item)}
          style={{alignSelf: "flex-start", paddingVertical: 7, paddingHorizontal: 2}}
          accessibilityRole="button"
          accessibilityLabel={compareSelectionStore.contains(item?.tutor_id) ? "Remove tutor from comparison" : "Add tutor to comparison"}
        >
          <Text style={{color: PRIMARY_COLOR, fontWeight: "700", fontSize: 13}}>
            {compareSelectionStore.contains(item?.tutor_id)
              ? `✓ Added to compare (${compareSelectionStore.positionOf(item?.tutor_id)})`
              : `＋ Compare (${compareState.tutorIds.length}/3)`}
          </Text>
        </TouchableOpacity>

        {/* INSTITUTE / GRADE */}
        <View style={styles.tutorInfoRow}>
          <View style={styles.infoItem}>
            <Icon name="school" size={15} color="#64748B" />
            <Text style={styles.infoText} numberOfLines={1}>
              {institute}
            </Text>
          </View>

          <View style={styles.infoItem}>
            <Icon name="grade" size={15} color="#64748B" />
            <Text style={styles.infoText}>Grade: {grade}</Text>
          </View>
        </View>

        {/* QUALIFICATION / EXPERIENCE */}
        <View style={styles.tutorInfoRow}>
          <View style={styles.infoItem}>
            <Icon name="workspace-premium" size={15} color="#64748B" />
            <Text style={styles.infoText} numberOfLines={1}>
              {item?.qualification || "Qualification unavailable"}
            </Text>
          </View>

          <View style={styles.infoItem}>
            <Icon name="work" size={15} color="#64748B" />
            <Text style={styles.infoText} numberOfLines={1}>
              {item?.experience !== "" && item?.experience != null
                ? `${item.experience} years`
                : "Experience N/A"}
            </Text>
          </View>
        </View>

        {/* LAB COMPLETED */}
        {labCompleted !== null && (
          <View style={styles.labRow}>
            <Icon
              name={labCompleted ? "check-circle" : "cancel"}
              size={16}
              color={labCompleted ? "#16A34A" : "#94A3B8"}
            />
            <Text
              style={[
                styles.labText,
                { color: labCompleted ? "#15803D" : "#64748B" },
              ]}
            >
              {labCompleted ? "Lab completed" : "Lab not completed"}
            </Text>
          </View>
        )}

        {/* PROGRAMMING LANGUAGES */}
        {languages.length > 0 && (
          <View style={styles.chipsSection}>
            <Text style={styles.chipsLabel}>Programming Languages</Text>
            <View style={styles.chipsWrap}>
              {languages.map((lang, index) => (
                <View
                  key={`${lang?.language_id ?? index}-${index}`}
                  style={styles.languageChip}
                >
                  <Text style={styles.languageChipText}>
                    {lang?.language_name || "Language"}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* PREVIOUS TEACHERS */}
        {previousTeachers.length > 0 && (
          <View style={styles.chipsSection}>
            <Text style={styles.chipsLabel}>Previous Teachers</Text>
            {previousTeachers.slice(0, 3).map((teacher, index) => (
              <View
                key={`${teacher?.previous_teacher_id ?? index}-${index}`}
                style={styles.previousTeacherRow}
              >
                <Icon name="person-outline" size={14} color="#64748B" />
                <Text style={styles.previousTeacherText} numberOfLines={1}>
                  {teacher?.teacher_name || "Teacher"}
                  {teacher?.institute ? ` • ${teacher.institute}` : ""}
                  {teacher?.study_year ? ` • ${teacher.study_year}` : ""}
                </Text>
              </View>
            ))}
            {previousTeachers.length > 3 && (
              <Text style={styles.moreText}>
                +{previousTeachers.length - 3} more
              </Text>
            )}
          </View>
        )}

        {/* PAYMENT */}
        <View style={styles.feeRow}>
          <Icon name="payments" size={17} color={PRIMARY_COLOR} />
          <Text style={styles.feeText}>Rs. {hourlyRate} / hour</Text>
        </View>

        {/* LOCATION */}
        <View style={styles.locationContainer}>
          <View style={styles.metaRow}>
            <Icon name="place" size={17} color="#64748B" />
            <Text style={styles.metaText} numberOfLines={2}>
              {item?.location || "Tutor location unavailable"}
            </Text>
          </View>

          <View style={styles.modeBadge}>
            <Icon name="home" size={14} color={PRIMARY_COLOR} />
            <Text style={styles.modeBadgeText}>Non-Visiting</Text>
          </View>
        </View>

        {/* LT ROOM */}
        <View style={styles.ltRoomCard}>
          <View style={styles.ltRoomHeader}>
            <View style={styles.ltRoomTitleRow}>
              <Icon name="meeting-room" size={18} color={PRIMARY_COLOR} />
              <Text style={styles.ltRoomTitle}>
                {item?.lt_room_name || "LT Room"}
              </Text>
            </View>

            <View style={styles.ltAvailableBadge}>
              <View style={styles.ltAvailableDot} />
              <Text style={styles.ltAvailableText}>Available</Text>
            </View>
          </View>

          <View style={styles.ltRoomStats}>
            <View style={styles.ltRoomStat}>
              <Icon name="groups" size={16} color="#64748B" />
              <Text style={styles.ltRoomStatText}>
                Capacity: {roomCapacity}
              </Text>
            </View>

            <View style={styles.ltRoomStat}>
              <Icon name="person" size={16} color="#64748B" />
              <Text style={styles.ltRoomStatText}>Booked: {bookedCount}</Text>
            </View>

            <View style={styles.ltRoomStat}>
              <Icon name="event-seat" size={16} color={PRIMARY_COLOR} />
              <Text style={styles.ltRoomRemainingText}>
                Remaining: {remainingCapacity}
              </Text>
            </View>
          </View>
        </View>

        {/* PLAN PROGRESS */}
        {tutorSelected && (
          <View style={styles.planProgressRow}>
            <Icon name="event-available" size={16} color={PRIMARY_COLOR} />
            <Text style={styles.planProgressText}>
              Selected slots: {tutorSelectedSlots.length} / {requiredSlots}{" "}
              per week
            </Text>
          </View>
        )}

        {/* SLOT */}
        <View
          style={[
            styles.slotCardAvailable,
            selected && styles.slotCardSelected,
          ]}
        >
          <View style={styles.slotHeaderRow}>
            <View style={styles.statusBadge}>
              <View style={styles.statusDot} />
              <Text style={styles.statusText}>
                {selected ? "Slot Selected" : "Available Slot"}
              </Text>
            </View>
          </View>

          <View style={styles.slotDetailGrid}>
            <View style={styles.slotDetailItem}>
              <Icon name="event" size={16} color="#475569" />
              <Text style={styles.slotDetailText}>{formatDay(item?.day)}</Text>
            </View>

            <View style={styles.slotDetailItem}>
              <Icon name="schedule" size={16} color="#475569" />
              <Text style={styles.slotDetailText}>{formatTime(item?.time)}</Text>
            </View>
            <TutorLeaveInfo tutorId={item?.tutor_id} day={item?.day} time={item?.time} />
          </View>

          <Text style={styles.availabilityMessage}>
            {item?.availability_message || "LT room is available for this slot."}
          </Text>
        </View>

        {/* SELECT BUTTON */}
        <TouchableOpacity
          style={[
            styles.requestButton,
            selected && styles.requestButtonSelected,
          ]}
          activeOpacity={0.8}
          onPress={() => toggleTutorSelection(item)}
        >
          <Icon
            name={selected ? "check-circle" : "add-circle-outline"}
            size={18}
            color="#FFFFFF"
          />
          <Text style={styles.requestButtonText}>
            {selected
              ? "Slot Selected (tap to remove)"
              : tutorSelected
              ? `Add Slot (${tutorSelectedSlots.length}/${requiredSlots})`
              : "Select Slot"}
          </Text>
        </TouchableOpacity>
      </View>
    );
  };

  // ======================================================
  // MAIN UI
  // ======================================================

  // Everything under the top bar scrolls together with the tutor cards.
  const listHeader = (
    <View>
      <View style={styles.listHeaderBleed}>
        {/* MODE INFORMATION */}
        <View style={styles.modeInformation}>
          <View style={styles.modeInformationIcon}>
            <Icon name="home" size={18} color={PRIMARY_COLOR} />
          </View>

          <View style={styles.modeInformationTextContainer}>
            <Text style={styles.modeInformationTitle}>Non-Visiting Learning</Text>
            <Text style={styles.modeInformationText}>
              You will attend your class at the tutor's location in an available
              LT room.
            </Text>
          </View>
        </View>

        {recommendedTutorId ? (
          <View style={styles.recommendationBanner}>
            <Icon name="star" size={19} color="#F59E0B" />
            <View style={styles.recommendationTextContainer}>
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

          <View style={styles.planBannerTextContainer}>
            <Text style={styles.planBannerTitle}>
              {planTypeState === "Accelerated"
                ? "Fast Track Plan"
                : "Normal Plan"}{" "}
              · select {requiredSlots} slot{requiredSlots > 1 ? "s" : ""} per
              tutor
            </Text>

            <Text style={styles.planBannerText}>
              Only tutors with at least {requiredSlots} common free weekly slot
              {requiredSlots > 1 ? "s" : ""} are shown. Tap {requiredSlots}{" "}
              common slot{requiredSlots > 1 ? "s" : ""} on a tutor card to build
              the weekly schedule, then send the request.
            </Text>
          </View>
        </View>

        {/* SEARCH */}
        <View style={styles.searchSection}>
          <View style={styles.searchInputContainer}>
            <Icon name="search" size={20} color="#94A3B8" />

            <TextInput
              placeholder="Search tutor, previous tutor, institute..."
              placeholderTextColor="#94A3B8"
              value={search}
              onChangeText={setSearch}
              style={styles.searchInput}
              clearButtonMode="while-editing"
            />

            {search.length > 0 && Platform.OS !== "ios" && (
              <TouchableOpacity onPress={() => setSearch("")}>
                <Icon name="close" size={18} color="#94A3B8" />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* SORT */}
        <View style={styles.sortSection}>
          <Text style={styles.sortLabel}>Sort by:</Text>
          <View style={styles.sortButtonsRow}>
            {SORT_OPTIONS.map(renderSortButton)}
          </View>
          <TouchableOpacity
            onPress={() => {setDraftFilters({...filters}); setFiltersVisible(true);}}
            style={{alignSelf: "flex-start", marginTop: 8, paddingVertical: 7, paddingHorizontal: 11, borderRadius: 8, backgroundColor: "#E6F4F1"}}
          >
            <Text style={{color: PRIMARY_COLOR, fontWeight: "700"}}>Advanced filters</Text>
          </TouchableOpacity>
        </View>

        {compareState.tutorIds.length > 0 && (
          <View style={{marginHorizontal: 14, marginBottom: 10, padding: 12, borderRadius: 12, backgroundColor: "#E8F5F2", flexDirection: "row", alignItems: "center", justifyContent: "space-between"}}>
            <Text style={{flex: 1, color: "#24534C", fontWeight: "700"}}>{compareState.tutorIds.length} of 2–3 tutors marked to compare</Text>
            <TouchableOpacity disabled={compareState.tutorIds.length < 2} onPress={openCompareScreen} style={{paddingHorizontal: 14, paddingVertical: 9, borderRadius: 9, backgroundColor: compareState.tutorIds.length < 2 ? "#AABBB7" : PRIMARY_COLOR}}>
              <Text style={{color: "white", fontWeight: "800"}}>{compareState.tutorIds.length < 2 ? "Add one more" : "Compare now"}</Text>
            </TouchableOpacity>
          </View>
        )}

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
          {previousTutors.length > 0 ? (
                <View>
                  <Text style={{ fontSize: 14, fontWeight: "800", color: "#0F172A", marginBottom: 8 }}>
                    Your previous tutors
                  </Text>
                  {previousTutors.map((rows) => (
                    <PreviousTutorCard
                      courseName={courseName}
                      key={rows[0].tutor_id}
                      rows={rows}
                      requiredSlots={requiredSlots}
                      selectedCount={getTutorSelectedSlots(rows[0].tutor_id).length}
                      isSlotSelected={isSlotSelected}
                      onToggleSlot={toggleTutorSelection}
                      onToggleCompare={toggleCompare}
                    />
                  ))}
                  {otherTutors.length > 0 && (
                    <Text style={{ fontSize: 14, fontWeight: "800", color: "#0F172A", marginBottom: 8 }}>
                      Other tutors
                    </Text>
                  )}
                </View>
              ) : null}
        </View>
      )}
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />

      {/* TOP BAR */}
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Icon name="arrow-back" size={22} color="#0F172A" />
        </TouchableOpacity>

        <View style={styles.titleContainer}>
          <Text style={styles.headerSubtitle}>NON-VISITING TUTOR</Text>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {courseName || "Available Tutors"}
          </Text>
        </View>

        <TouchableOpacity
          disabled={compareState.tutorIds.length < 2}
          onPress={openCompareScreen}
          style={{paddingHorizontal: 7, paddingVertical: 9, opacity: compareState.tutorIds.length < 2 ? 0.45 : 1}}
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
              <Text style={styles.loadingText}>Finding available tutors...</Text>
            </View>
          ) : previousTutors.length > 0 ? null : (
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconCircle}>
                <Icon name="meeting-room" size={32} color="#94A3B8" />
              </View>
            
              <Text style={styles.emptyTitle}>No Tutors Available</Text>
            
              <Text style={styles.emptySubtext}>
                {search
                  ? "No tutor matches your search."
                  : emptyMessage || DEFAULT_EMPTY_MESSAGE}
              </Text>
            </View>
          )
        }
      />

      {/* SELECTED TUTOR SUMMARY */}
      {selectedTutors.length > 0 && (
        <View style={styles.selectionBar}>
          <View style={styles.selectionInfo}>
            <View style={styles.selectionCountCircle}>
              <Text style={styles.selectionCountText}>
                {selectedTutors.length}
              </Text>
            </View>

            <View style={styles.selectionTextContainer}>
              <Text style={styles.selectionTitle}>
                Tutor{selectedTutors.length === 1 ? "" : "s"} Selected
              </Text>

              <Text style={styles.selectionSubtitle} numberOfLines={1}>
                {requiredSlots} slot(s) per week per tutor
              </Text>
            </View>
          </View>

          <View style={styles.selectionActions}>
            <TouchableOpacity
              onPress={clearSelectedTutors}
              style={styles.clearButton}
            >
              <Icon name="clear" size={18} color="#64748B" />
            </TouchableOpacity>

            {selectedTutors.length >= 2 && (
              <TouchableOpacity onPress={compareSelectedBookingTutors} style={{marginRight: 8, minHeight: 42, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: PRIMARY_COLOR, flexDirection: "row", alignItems: "center", justifyContent: "center"}} accessibilityRole="button" accessibilityLabel="Compare selected tutors">
                <Icon name="compare-arrows" size={17} color={PRIMARY_COLOR}/>
                <Text style={{color: PRIMARY_COLOR, fontWeight: "800", fontSize: 12, marginLeft: 3}}>Compare</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              onPress={openRequestModal}
              style={styles.continueButton}
            >
              <Text style={styles.continueButtonText}>Continue</Text>
              <Icon name="arrow-forward" size={17} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* ADVANCED FILTERS */}
      <Modal visible={filtersVisible} transparent animationType="fade" onRequestClose={() => setFiltersVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, {maxHeight: "85%"}]}>
            <View style={styles.modalHeader}>
              <View style={styles.modalHeaderTextContainer}><Text style={styles.modalHeaderTitle}>Advanced filters</Text><Text style={styles.modalHeaderSubtitle}>Narrow down the tutor list</Text></View>
              <TouchableOpacity onPress={() => setFiltersVisible(false)} style={styles.modalCloseButton}><Icon name="close" size={20} color="#64748B"/></TouchableOpacity>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding: 18}}>
              {[
                ["minRating", "Minimum rating", true],
                ["minFee", "Minimum fee (Rs.)", true],
                ["maxFee", "Maximum fee (Rs.)", true],
                ["minExperience", "Minimum experience (years)", false],
                ["maxDistance", "Maximum distance (km)", true],
              ].map(([key, label, decimal]) => <TextInput key={key} value={draftFilters[key]} onChangeText={(value) => setDraftFilters((current) => ({...current, [key]: value.replace(decimal ? /[^0-9.]/g : /[^0-9]/g, "")}))} keyboardType={decimal ? "decimal-pad" : "number-pad"} placeholder={label} placeholderTextColor="#94A3B8" style={{borderWidth: 1, borderColor: "#DCE6E3", borderRadius: 9, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 10, color: "#233B37"}}/>)}
              <TextInput value={draftFilters.qualification} onChangeText={(value) => setDraftFilters((current) => ({...current, qualification: value}))} placeholder="Qualification contains…" placeholderTextColor="#94A3B8" style={{borderWidth: 1, borderColor: "#DCE6E3", borderRadius: 9, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 10, color: "#233B37"}}/>
              <TouchableOpacity onPress={() => setDraftFilters((current) => ({...current, labOnly: !current.labOnly}))} style={{flexDirection: "row", alignItems: "center", paddingVertical: 10}}><Icon name={draftFilters.labOnly ? "check-box" : "check-box-outline-blank"} size={21} color={PRIMARY_COLOR}/><Text style={{marginLeft: 9, color: "#344541"}}>Only show tutors with completed lab</Text></TouchableOpacity>
              <View style={{flexDirection: "row", justifyContent: "space-between", marginTop: 16}}>
                <TouchableOpacity onPress={() => {const cleared = {minRating: "", minFee: "", maxFee: "", minExperience: "", qualification: "", maxDistance: "", labOnly: false}; setDraftFilters(cleared); setFilters(cleared); setFiltersVisible(false);}}><Text style={{color: "#64748B", fontWeight: "700", padding: 11}}>Clear filters</Text></TouchableOpacity>
                <TouchableOpacity onPress={() => {const values = [draftFilters.minRating,draftFilters.minFee,draftFilters.maxFee,draftFilters.minExperience,draftFilters.maxDistance].filter((v) => v !== "").map(Number); if (values.some((v) => !Number.isFinite(v) || v < 0) || (draftFilters.minFee && draftFilters.maxFee && Number(draftFilters.minFee) > Number(draftFilters.maxFee))) {Alert.alert("Invalid filters", "Enter valid non-negative values and ensure minimum fee does not exceed maximum fee."); return;} setFilters({...draftFilters}); setFiltersVisible(false);}} style={{backgroundColor: PRIMARY_COLOR, paddingHorizontal: 18, paddingVertical: 11, borderRadius: 9}}><Text style={{color: "white", fontWeight: "800"}}>Apply filters</Text></TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* REQUEST MODAL */}
      <Modal
        visible={requestModal}
        transparent
        animationType="fade"
        onRequestClose={closeRequestModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            {/* MODAL HEADER */}
            <View style={styles.modalHeader}>
              <View style={styles.modalHeaderTextContainer}>
                <Text style={styles.modalHeaderTitle}>Class Request</Text>
                <Text style={styles.modalHeaderSubtitle}>
                  {selectedTutors.length} tutor
                  {selectedTutors.length === 1 ? "" : "s"} selected
                </Text>
              </View>

              <TouchableOpacity
                onPress={closeRequestModal}
                disabled={requestLoading}
                style={styles.modalCloseButton}
              >
                <Icon name="close" size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.modalBody}
            >
              {/* SELECTED TUTORS */}
              <Text style={styles.fieldLabel}>Selected Tutors</Text>

              <View style={styles.selectedTutorsContainer}>
                {selectedTutors.map((tutor, index) => (
                  <View
                    key={`${tutor.tutor_id}-${index}`}
                    style={styles.selectedTutorRow}
                  >
                    <View style={styles.selectedTutorAvatar}>
                      <Text style={styles.selectedTutorAvatarText}>
                        {tutor?.tutor_name
                          ? tutor.tutor_name.charAt(0).toUpperCase()
                          : "T"}
                      </Text>
                    </View>

                    <View style={styles.selectedTutorInfo}>
                      <Text style={styles.selectedTutorName} numberOfLines={1}>
                        {tutor.tutor_name}
                      </Text>

                      <Text
                        style={styles.selectedTutorDetails}
                        numberOfLines={1}
                      >
                        {tutor.institute || "Institute unavailable"}
                      </Text>

                      <Text style={styles.selectedTutorRoom} numberOfLines={1}>
                        {tutor.lt_room_name || "LT Room"} • Remaining:{" "}
                        {tutor.lt_remaining_capacity}
                      </Text>

                      {(tutor.slots || []).map((slot, slotIndex) => (
                        <Text
                          key={`${slot.day}-${slot.time}-${slotIndex}`}
                          style={styles.selectedTutorDetails}
                        >
                          Slot {slotIndex + 1}: {formatSlot(slot.day, slot.time)}
                        </Text>
                      ))}
                    </View>

                    <TouchableOpacity
                      disabled={requestLoading}
                      onPress={() => removeTutorCompletely(tutor.tutor_id)}
                      style={styles.removeTutorButton}
                    >
                      <Icon name="close" size={18} color="#64748B" />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>

              {/* SELECTED SLOTS */}
              <View style={styles.summaryCard}>
                <Text style={styles.summaryTitle}>
                  Weekly Schedule ({requiredSlots} slot
                  {requiredSlots > 1 ? "s" : ""} per week per tutor)
                </Text>

                {selectedTutors.map((tutor, tutorIndex) => (
                  <View
                    key={`${tutor.tutor_id}-${tutorIndex}`}
                    style={{ marginTop: 6 }}
                  >
                    <View style={styles.summaryRow}>
                      <Icon name="person" size={16} color={PRIMARY_COLOR} />
                      <Text style={styles.summaryText}>
                        {tutorIndex + 1}. {tutor.tutor_name}
                      </Text>
                    </View>

                    {(tutor.slots || []).map((slot, slotIndex) => (
                      <View
                        key={`${slot.day}-${slot.time}-${slotIndex}`}
                        style={[styles.summaryRow, { marginLeft: 22 }]}
                      >
                        <Text style={styles.summaryText}>
                          Slot {slotIndex + 1}: {formatSlot(slot.day, slot.time)}
                        </Text>
                      </View>
                    ))}
                  </View>
                ))}

                <View style={styles.summaryModeRow}>
                  <Icon name="home" size={16} color={PRIMARY_COLOR} />
                  <Text style={styles.summaryModeText}>
                    Student will visit the tutor's location
                  </Text>
                </View>

                <View style={styles.summaryModeRow}>
                  <Icon name="meeting-room" size={16} color={PRIMARY_COLOR} />
                  <Text style={styles.summaryModeText}>
                    LT room availability confirmed
                  </Text>
                </View>
              </View>

              {/* INFO */}
              <View style={styles.infoNotice}>
                <Icon name="info-outline" size={18} color={PRIMARY_COLOR} />
                <Text style={styles.infoNoticeText}>
                  The first selected tutor will receive your request first. If
                  the tutor does not accept within 2 minutes, the request can
                  move to the next selected tutor.
                </Text>
              </View>

              {/* ===================================== */}
              {/* LEARNING MODE */}
              {/* ===================================== */}

              {/* <Text style={styles.fieldLabel}>Learning Mode</Text>

              <View style={styles.segmentedControl}>
                <TouchableOpacity
                  style={[
                    styles.segmentButton,
                    learningMode === "FullTime" && styles.segmentButtonActive,
                  ]}
                  onPress={() => setLearningMode("FullTime")}
                  disabled={requestLoading}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      learningMode === "FullTime" && styles.segmentTextActive,
                    ]}
                  >
                    Full Time
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.segmentButton,
                    learningMode === "SpecificTime" &&
                      styles.segmentButtonActive,
                  ]}
                  onPress={() => setLearningMode("SpecificTime")}
                  disabled={requestLoading}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      learningMode === "SpecificTime" &&
                        styles.segmentTextActive,
                    ]}
                  >
                    Specific Time
                  </Text>
                </TouchableOpacity>
              </View> */}

              {/* DURATION */}
              {/* {learningMode === "SpecificTime" && (
                <View style={styles.durationSection}>
                  <Text style={styles.fieldLabel}>Duration Value</Text>

                  <View style={styles.textInputWrapper}>
                    <Icon
                      name="timer"
                      size={18}
                      color="#94A3B8"
                      style={{ marginRight: 8 }}
                    />

                    <TextInput
                      placeholder="e.g. 4"
                      placeholderTextColor="#94A3B8"
                      keyboardType="numeric"
                      value={learningDuration}
                      onChangeText={setLearningDuration}
                      style={styles.modalTextInput}
                      editable={!requestLoading}
                    />
                  </View>

                  <Text style={[styles.fieldLabel, { marginTop: 14 }]}>
                    Duration Unit
                  </Text>

                  <View style={styles.unitChipContainer}>
                    {DURATION_UNITS.map((unit) => {
                      const isSelected = learningDurationUnit === unit;

                      return (
                        <TouchableOpacity
                          key={unit}
                          style={[
                            styles.unitChip,
                            isSelected && styles.unitChipSelected,
                          ]}
                          onPress={() => setLearningDurationUnit(unit)}
                          disabled={requestLoading}
                        >
                          <Text
                            style={[
                              styles.unitChipText,
                              isSelected && styles.unitChipTextSelected,
                            ]}
                          >
                            {unit}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              )} */}

              <Text style={styles.fieldLabel}>Enrolled course plan</Text>
              <Text style={{ color: "#64748B", fontSize: 13, marginBottom: 12 }}>
                {planType === "Accelerated" ? "Fast track" : "Normal"}: {planWeeks} weeks · {planClassesPerWeek} class(es) per week · 16 classes total. The saved plan will be used. Matching weekly availability is required.
              </Text>

              {/* MODAL ACTIONS */}
              <View style={styles.modalActions}>
                <TouchableOpacity
                  disabled={requestLoading}
                  style={[
                    styles.submitButton,
                    requestLoading && styles.disabledButton,
                  ]}
                  onPress={sendRequest}
                >
                  {requestLoading ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <Icon
                        name="send"
                        size={17}
                        color="#FFFFFF"
                        style={{ marginRight: 7 }}
                      />
                      <Text style={styles.submitButtonText}>
                        Send Request to {selectedTutors.length} Tutor
                        {selectedTutors.length === 1 ? "" : "s"}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  disabled={requestLoading}
                  style={styles.cancelButton}
                  onPress={closeRequestModal}
                >
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

// ======================================================
// STYLES
// ======================================================

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },

  // TOP BAR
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

  titleContainer: {
    alignItems: "center",
    flex: 1,
  },

  headerSubtitle: {
    fontSize: 10,
    fontWeight: "700",
    color: PRIMARY_COLOR,
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },

  headerTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0F172A",
    marginTop: 2,
  },

  // MODE INFORMATION
  modeInformation: {
    marginHorizontal: 16,
    marginTop: 12,
    padding: 11,
    borderRadius: 12,
    backgroundColor: "#F0FDFA",
    borderWidth: 1,
    borderColor: "#CCFBF1",
    flexDirection: "row",
    alignItems: "center",
  },

  modeInformationIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },

  modeInformationTextContainer: {
    flex: 1,
    marginLeft: 9,
  },

  modeInformationTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: "#115E59",
  },

  modeInformationText: {
    fontSize: 11,
    color: "#0F766E",
    marginTop: 2,
    lineHeight: 16,
  },

  // SEARCH
  searchSection: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
  },

  searchInputContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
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

  // SORT
  sortSection: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    paddingTop: 4,
    backgroundColor: "#F8FAFC",
  },

  sortLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: "#334155",
    marginBottom: 8,
  },

  sortButtonsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  sortButton: {
    flex: 1,
    height: 38,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
    marginHorizontal: 3,
  },

  sortButtonActive: {
    backgroundColor: PRIMARY_COLOR,
    borderColor: PRIMARY_COLOR,
  },

  sortButtonText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#475569",
  },

  sortButtonTextActive: {
    color: "#FFFFFF",
    fontWeight: "700",
  },

  // SELECTION BAR
  selectionBar: {
    marginHorizontal: 16,
    marginBottom: 10,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#D1FAE5",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  selectionInfo: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
  },

  selectionCountCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: PRIMARY_COLOR,
    alignItems: "center",
    justifyContent: "center",
  },

  selectionCountText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },

  selectionTextContainer: {
    flex: 1,
    marginLeft: 9,
  },

  selectionTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0F172A",
  },

  selectionSubtitle: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 2,
  },

  selectionActions: {
    flexDirection: "row",
    alignItems: "center",
    marginLeft: 8,
  },

  clearButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F1F5F9",
    marginRight: 6,
  },

  continueButton: {
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 9,
    backgroundColor: PRIMARY_COLOR,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },

  continueButtonText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
    marginRight: 5,
  },

  // LOADING
  centerContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },

  loadingText: {
    marginTop: 12,
    color: "#64748B",
    fontSize: 14,
    fontWeight: "500",
  },

  // LIST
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

  // CARD
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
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

  recommendationTextContainer: { flex: 1, marginLeft: 8 },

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

  avatarContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#DBEAFE",
    alignItems: "center",
    justifyContent: "center",
  },

  avatarText: {
    fontSize: 18,
    fontWeight: "700",
    color: PRIMARY_COLOR,
  },

  headerInfo: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },

  tutorName: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0F172A",
  },

  ratingRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 2,
  },

  ratingVal: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0F172A",
    marginLeft: 4,
  },

  reviewCount: {
    fontSize: 13,
    color: "#64748B",
    marginLeft: 4,
  },

  // CHECKBOX
  checkbox: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: "#CBD5E1",
    alignItems: "center",
    justifyContent: "center",
  },

  checkboxSelected: {
    backgroundColor: PRIMARY_COLOR,
    borderColor: PRIMARY_COLOR,
  },

  // TUTOR INFO
  tutorInfoRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
  },

  infoItem: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    marginRight: 8,
  },

  infoText: {
    flex: 1,
    fontSize: 12,
    color: "#475569",
    marginLeft: 5,
  },

  // LAB / LANGUAGES / PREVIOUS TEACHERS
  labRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 10,
  },

  labText: {
    fontSize: 12,
    fontWeight: "600",
    marginLeft: 6,
  },

  chipsSection: {
    marginTop: 10,
  },

  chipsLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#64748B",
    textTransform: "uppercase",
    marginBottom: 5,
  },

  chipsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
  },

  languageChip: {
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#DBEAFE",
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginRight: 6,
    marginBottom: 6,
  },

  languageChipText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#1D4ED8",
  },

  previousTeacherRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 3,
  },

  previousTeacherText: {
    flex: 1,
    fontSize: 12,
    color: "#475569",
    marginLeft: 5,
  },

  moreText: {
    fontSize: 11,
    color: "#94A3B8",
    marginTop: 3,
  },

  // FEE
  feeRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 10,
  },

  feeText: {
    fontSize: 13,
    fontWeight: "700",
    color: PRIMARY_COLOR,
    marginLeft: 6,
  },

  // LOCATION
  locationContainer: {
    marginTop: 9,
    paddingTop: 9,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    marginRight: 8,
  },

  metaText: {
    flex: 1,
    fontSize: 12,
    color: "#475569",
    marginLeft: 6,
  },

  modeBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: "#F0FDFA",
    borderWidth: 1,
    borderColor: "#CCFBF1",
  },

  modeBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#0F766E",
    marginLeft: 4,
  },

  // LT ROOM
  ltRoomCard: {
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },

  ltRoomHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  ltRoomTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },

  ltRoomTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0F172A",
    marginLeft: 7,
  },

  ltAvailableBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 7,
    backgroundColor: "#DCFCE7",
  },

  ltAvailableDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#16A34A",
    marginRight: 5,
  },

  ltAvailableText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#15803D",
  },

  ltRoomStats: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginTop: 9,
  },

  ltRoomStat: {
    flexDirection: "row",
    alignItems: "center",
    marginRight: 12,
    marginTop: 4,
  },

  ltRoomStatText: {
    fontSize: 11,
    color: "#64748B",
    marginLeft: 4,
  },

  ltRoomRemainingText: {
    fontSize: 11,
    fontWeight: "700",
    color: PRIMARY_COLOR,
    marginLeft: 4,
  },

  // SLOT
  slotCardAvailable: {
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
    backgroundColor: "#F0FDF4",
    borderWidth: 1,
    borderColor: "#DCFCE7",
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

  planBannerTextContainer: {
    flex: 1,
    marginLeft: 8,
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

  slotHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: "#DCFCE7",
  },

  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 6,
    backgroundColor: "#16A34A",
  },

  statusText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#15803D",
  },

  slotDetailGrid: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 8,
  },

  slotDetailItem: {
    flexDirection: "row",
    alignItems: "center",
    marginRight: 16,
  },

  slotDetailText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#334155",
    marginLeft: 6,
  },

  availabilityMessage: {
    fontSize: 11,
    color: "#15803D",
    marginTop: 8,
    lineHeight: 16,
  },

  // REQUEST BUTTON
  requestButton: {
    backgroundColor: PRIMARY_COLOR,
    borderRadius: 10,
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 14,
  },

  requestButtonSelected: {
    backgroundColor: "#15803D",
  },

  requestButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "600",
    marginLeft: 6,
  },

  // EMPTY
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 48,
    paddingHorizontal: 24,
  },

  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },

  emptyTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0F172A",
  },

  emptySubtext: {
    fontSize: 13,
    color: "#64748B",
    textAlign: "center",
    marginTop: 4,
    lineHeight: 18,
  },

  // MODAL
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.5)",
    justifyContent: "center",
    padding: 20,
  },

  modalCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    maxHeight: "88%",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 10,
    overflow: "hidden",
  },

  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },

  modalHeaderTextContainer: {
    flex: 1,
  },

  modalHeaderTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#0F172A",
  },

  modalHeaderSubtitle: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2,
  },

  modalCloseButton: {
    padding: 4,
  },

  modalBody: {
    padding: 20,
  },

  // SELECTED TUTORS
  selectedTutorsContainer: {
    marginBottom: 16,
  },

  selectedTutorRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 10,
    padding: 9,
    marginBottom: 7,
  },

  selectedTutorAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
  },

  selectedTutorAvatarText: {
    fontSize: 14,
    fontWeight: "700",
    color: PRIMARY_COLOR,
  },

  selectedTutorInfo: {
    flex: 1,
    marginLeft: 9,
  },

  selectedTutorName: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0F172A",
  },

  selectedTutorDetails: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 2,
  },

  selectedTutorRoom: {
    fontSize: 10,
    fontWeight: "600",
    color: PRIMARY_COLOR,
    marginTop: 2,
  },

  removeTutorButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
  },

  // SUMMARY
  summaryCard: {
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    marginBottom: 16,
  },

  summaryTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: "#64748B",
    textTransform: "uppercase",
    marginBottom: 8,
  },

  summaryRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 4,
  },

  summaryText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#0F172A",
    marginLeft: 8,
  },

  summaryModeRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 6,
    paddingTop: 7,
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
  },

  summaryModeText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
    color: "#0F766E",
    marginLeft: 8,
  },

  // INFO NOTICE
  infoNotice: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#F0FDFA",
    borderWidth: 1,
    borderColor: "#CCFBF1",
    borderRadius: 10,
    padding: 11,
    marginBottom: 16,
  },

  infoNoticeText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: "#115E59",
    marginLeft: 8,
  },

  // FORM
  fieldLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#334155",
    marginBottom: 8,
  },

  segmentedControl: {
    flexDirection: "row",
    backgroundColor: "#F1F5F9",
    borderRadius: 10,
    padding: 3,
    marginBottom: 16,
  },

  segmentButton: {
    flex: 1,
    paddingVertical: 10,
    alignItems: "center",
    borderRadius: 8,
  },

  segmentButtonActive: {
    backgroundColor: "#FFFFFF",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 1,
  },

  segmentText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#64748B",
  },

  segmentTextActive: {
    color: PRIMARY_COLOR,
  },

  // DURATION
  durationSection: {
    marginBottom: 16,
  },

  textInputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
  },

  modalTextInput: {
    flex: 1,
    fontSize: 14,
    color: "#0F172A",
  },

  unitChipContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
  },

  unitChip: {
    flex: 1,
    paddingVertical: 10,
    alignItems: "center",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
    marginHorizontal: 3,
  },

  unitChipSelected: {
    borderColor: PRIMARY_COLOR,
    backgroundColor: "#EFF6FF",
  },

  unitChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#64748B",
  },

  unitChipTextSelected: {
    color: PRIMARY_COLOR,
  },

  // MODAL ACTIONS
  modalActions: {
    marginTop: 8,
  },

  submitButton: {
    backgroundColor: PRIMARY_COLOR,
    borderRadius: 10,
    minHeight: 46,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },

  submitButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "600",
  },

  disabledButton: {
    opacity: 0.6,
  },

  cancelButton: {
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 6,
  },

  cancelButtonText: {
    color: "#64748B",
    fontSize: 14,
    fontWeight: "600",
  },
});

export default StudentFindTutorNonVisiting;
















































// import React, { useEffect, useRef, useState } from "react";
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

// const PRIMARY_COLOR = colors?.primary || "#249688";

// const DURATION_UNITS = ["Days", "Weeks", "Months"];

// // Backend accepts: institute | feedback | grade | fee
// const SORT_OPTIONS = [
//   { key: "institute", label: "Institute" },
//   { key: "feedback", label: "Feedback" },
//   { key: "grade", label: "Grade" },
//   { key: "fee", label: "Payment" },
// ];

// const DEFAULT_EMPTY_MESSAGE =
//   "No approved Non-Visiting tutors have an available common slot and LT room for this course.";

// // ======================================================
// // HELPERS
// // ======================================================

// const toNumber = (value, fallback = 0) => {
//   const n = Number(value);
//   return Number.isFinite(n) ? n : fallback;
// };

// const parseBoolean = (value) => {
//   if (value === true || value === 1) return true;
//   if (value === false || value === 0) return false;
//   if (typeof value === "string") {
//     const v = value.trim().toLowerCase();
//     if (v === "true" || v === "1" || v === "yes") return true;
//     if (v === "false" || v === "0" || v === "no") return false;
//   }
//   return null; // unknown / not provided
// };

// const StudentFindTutorNonVisiting = ({ navigation, route }) => {
//   const { courseId, courseName, planType, planWeeks, planClassesPerWeek } = route.params || {};
//   const recommendedTutorId = Number(route.params?.recommendedTutorId) || null;
//   const recommendedTutorName =
//     route.params?.recommendedTutorName || "Recommended tutor";

//   // ======================================================
//   // STATE
//   // ======================================================

//   const [tutorsData, setTutorsData] = useState([]);
//   const [loading, setLoading] = useState(true);
//   const [search, setSearch] = useState("");
//   const [sortBy, setSortBy] = useState("feedback");
//   const [emptyMessage, setEmptyMessage] = useState("");

//   const [selectedTutors, setSelectedTutors] = useState([]);
//   const [selectedRequestDay, setSelectedRequestDay] = useState("");
//   const [selectedRequestTime, setSelectedRequestTime] = useState("");

//   const [requestModal, setRequestModal] = useState(false);
//   const [learningMode, setLearningMode] = useState("FullTime");
//   const [learningDuration, setLearningDuration] = useState("");
//   const [learningDurationUnit, setLearningDurationUnit] = useState("Weeks");

//   // Number of weekly slots each tutor must be selected
//   // for (1 / 2 / 4 according to the enrolled course
//   // plan). Initialized from the previous screen and
//   // refreshed from the search API response.
//   const [requiredSlots, setRequiredSlots] = useState(
//     Number(planClassesPerWeek) > 0 ? Number(planClassesPerWeek) : 1
//   );

//   const [planTypeState, setPlanTypeState] = useState(planType || "Normal");

//   // =====================================
//   // ACCELERATED COURSE PLAN
//   // =====================================
//   const [requestLoading, setRequestLoading] = useState(false);

//   // Prevents an older response from overwriting a newer one
//   const fetchIdRef = useRef(0);

//   // ======================================================
//   // FETCH TUTORS
//   // ======================================================

//   useEffect(() => {
//     fetchTutors(sortBy);
//     // eslint-disable-next-line react-hooks/exhaustive-deps
//   }, [sortBy]);

//   const fetchTutors = async (selectedSort = "feedback") => {
//     const myFetchId = ++fetchIdRef.current;
//     const isLatest = () => myFetchId === fetchIdRef.current;

//     try {
//       setLoading(true);

//       if (!courseId) {
//         Alert.alert("Error", "Course information is missing.");
//         navigation.goBack();
//         return;
//       }

//       const token = await AsyncStorage.getItem("token");

//       if (!token) {
//         Alert.alert(
//           "Authentication Error",
//           "Your login session has expired. Please login again."
//         );
//         setTutorsData([]);
//         return;
//       }

//       // Backend only needs courseId + sortBy
//       const url =
//         `${BASE_URL}/Student/search-non-visiting-tutors` +
//         `?courseId=${encodeURIComponent(courseId)}` +
//         `&sortBy=${encodeURIComponent(selectedSort)}`;

//       console.log("SEARCH NON-VISITING TUTORS:", url);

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
//       } catch (error) {
//         console.log("JSON PARSE ERROR:", error);
//         data = { message: responseText || "Invalid server response." };
//       }

//       console.log("NON-VISITING SEARCH STATUS:", response.status);

//       // Ignore outdated responses
//       if (!isLatest()) {
//         return;
//       }

//       // ---------------- SUCCESS ----------------
//       if (response.ok) {
//         const fetchedTutors = Array.isArray(data?.tutors)
//           ? data.tutors
//           : [];

//         setTutorsData(
//           recommendedTutorId
//             ? [...fetchedTutors].sort((a, b) => {
//                 const aRecommended =
//                   Number(a?.tutor_id) === recommendedTutorId;
//                 const bRecommended =
//                   Number(b?.tutor_id) === recommendedTutorId;
//                 if (aRecommended === bRecommended) return 0;
//                 return aRecommended ? -1 : 1;
//               })
//             : fetchedTutors
//         );

//         // Plan requirement returned by the backend
//         // (authoritative source of truth).

//         if (Number(data?.required_slots_per_week) > 0) {
//           setRequiredSlots(Number(data.required_slots_per_week));
//         }

//         if (data?.plan_type) {
//           setPlanTypeState(data.plan_type);
//         }

//         setEmptyMessage("");
//         return;
//       }

//       // ---------------- ERRORS ----------------
//       setTutorsData([]);

//       // 401: student / token problem
//       if (response.status === 401) {
//         setEmptyMessage("");
//         Alert.alert(
//           "Authentication Error",
//           data?.message || "Your login session has expired. Please login again."
//         );
//         return;
//       }

//       // 404: course not found, student has no schedules,
//       // or no tutor / LT room available. Show inside the empty state.
//       if (response.status === 404) {
//         setEmptyMessage(data?.message || DEFAULT_EMPTY_MESSAGE);
//         return;
//       }

//       // Anything else (500 etc.)
//       setEmptyMessage(
//         data?.message || "Unable to load available tutors right now."
//       );

//       Alert.alert("Error", data?.message || "Unable to load available tutors.");
//     } catch (error) {
//       console.log("FETCH NON-VISITING TUTORS ERROR:", error);

//       if (isLatest()) {
//         setTutorsData([]);
//         setEmptyMessage("Unable to connect to the server.");
//         Alert.alert("Error", "Unable to load available tutors.");
//       }
//     } finally {
//       if (isLatest()) {
//         setLoading(false);
//       }
//     }
//   };

//   // ======================================================
//   // SMALL GETTERS
//   // ======================================================

//   const getInstitute = (item) => item?.institute || "Institute unavailable";
//   const getGrade = (item) => item?.grade || "N/A";
//   const getHourlyRate = (item) => toNumber(item?.hourly_rate, 0);
//   const getRating = (item) => toNumber(item?.average_rating, 0);
//   const getReviewCount = (item) => toNumber(item?.total_reviews, 0);
//   const getRoomCapacity = (item) => toNumber(item?.lt_room_capacity, 0);
//   const getBookedCount = (item) => toNumber(item?.lt_booked_count, 0);
//   const getRemainingCapacity = (item) =>
//     toNumber(item?.lt_remaining_capacity, 0);

//   // ======================================================
//   // SELECTION HELPERS
//   // ======================================================

//   // Tutor selected at all (any slot)
//   const isTutorSelected = (tutorId) =>
//     selectedTutors.some((t) => Number(t?.tutor_id) === Number(tutorId));

//   // All slots currently selected for one tutor
//   const getTutorSelectedSlots = (tutorId) => {
//     const tutor = selectedTutors.find(
//       (t) => Number(t?.tutor_id) === Number(tutorId)
//     );

//     return tutor?.slots || [];
//   };

//   // Exact tutor + day + time selected (used for card highlight)
//   const isSlotSelected = (item) =>
//     selectedTutors.some(
//       (t) =>
//         Number(t?.tutor_id) === Number(item?.tutor_id) &&
//         String(t?.day || "").trim() === String(item?.day || "").trim() &&
//         String(t?.time || "").trim() === String(item?.time || "").trim()
//     );

//   const clearSelectedTutors = () => {
//     if (requestLoading) return;
//     setSelectedTutors([]);
//     setSelectedRequestDay("");
//     setSelectedRequestTime("");
//   };

//   // Removes a tutor and ALL their selected slots
//   // (used by the request modal's remove button).
//   const removeTutorCompletely = (tutorId) => {
//     if (requestLoading) return;

//     const remaining = selectedTutors.filter(
//       (t) => Number(t?.tutor_id) !== Number(tutorId)
//     );

//     setSelectedTutors(remaining);

//     const firstRemaining = remaining[0]?.slots?.[0];

//     setSelectedRequestDay(firstRemaining?.day || "");
//     setSelectedRequestTime(firstRemaining?.time || "");
//   };

//   const toggleTutorSelection = (item) => {
//     const tutorId = Number(item?.tutor_id);

//     if (!tutorId) {
//       Alert.alert("Error", "Invalid tutor selected.");
//       return;
//     }

//     // ---------------- VALIDATE SLOT ----------------
//     if (item?.is_available !== true) {
//       Alert.alert(
//         "Tutor Unavailable",
//         item?.availability_message || "This tutor slot is not available."
//       );
//       return;
//     }

//     const itemDay = String(item?.day || "").trim();
//     const itemTime = String(item?.time || "").trim();

//     if (!itemDay || !itemTime) {
//       Alert.alert(
//         "Invalid Slot",
//         "This tutor does not have a valid available day and time."
//       );
//       return;
//     }

//     const alreadySelected = isTutorSelected(tutorId);

//     // ---------------- REMOVE ONE SLOT ----------------
//     if (alreadySelected && isSlotSelected(item)) {
//       const remaining = selectedTutors
//         .map((t) =>
//           Number(t?.tutor_id) === tutorId
//             ? {
//                 ...t,
//                 slots: (t.slots || []).filter(
//                   (slot) =>
//                     String(slot.day || "").trim() !== itemDay ||
//                     String(slot.time || "").trim() !== itemTime
//                 ),
//               }
//             : t
//         )
//         .filter((t) => (t.slots || []).length > 0);

//       setSelectedTutors(remaining);

//       const firstRemaining = remaining[0]?.slots?.[0];

//       setSelectedRequestDay(firstRemaining?.day || "");
//       setSelectedRequestTime(firstRemaining?.time || "");

//       if (remaining.length === 0) {
//         setRequestModal(false);
//       }

//       return;
//     }

//     // ---------------- ADD ANOTHER SLOT (PLAN LIMIT) ----------------
//     if (alreadySelected) {
//       const currentSlots = getTutorSelectedSlots(tutorId);

//       if (currentSlots.length >= requiredSlots) {
//         Alert.alert(
//           "Plan Limit Reached",
//           `Your plan allows exactly ${requiredSlots} slot(s) per week for this tutor. Remove a selected slot first to choose a different one.`
//         );
//         return;
//       }

//       setSelectedTutors((previous) =>
//         previous.map((t) =>
//           Number(t?.tutor_id) === tutorId
//             ? {
//                 ...t,
//                 slots: [
//                   ...(t.slots || []),
//                   { day: itemDay, time: itemTime },
//                 ],
//               }
//             : t
//         )
//       );

//       return;
//     }

//     // ---------------- ADD ----------------
//     const tutorObject = {
//       tutor_id: tutorId,
//       tutor_name: item?.tutor_name || "Tutor",
//       location: item?.location || "",
//       qualification: item?.qualification || "",
//       experience: item?.experience ?? "",
//       teaching_mode: item?.teaching_mode || "Non-Visiting",
//       course_id: item?.course_id ?? Number(courseId),
//       institute: item?.institute || "",
//       grade: item?.grade || "",
//       lab_completed: item?.lab_completed ?? null,
//       previous_teachers: Array.isArray(item?.previous_teachers)
//         ? item.previous_teachers
//         : [],
//       programming_languages: Array.isArray(item?.programming_languages)
//         ? item.programming_languages
//         : [],
//       hourly_rate: item?.hourly_rate ?? 0,
//       average_rating: item?.average_rating ?? 0,
//       total_reviews: item?.total_reviews ?? 0,
//       lt_room_id: item?.lt_room_id ?? null,
//       lt_room_name: item?.lt_room_name || "",
//       lt_room_capacity: item?.lt_room_capacity ?? 0,
//       lt_booked_count: item?.lt_booked_count ?? 0,
//       lt_remaining_capacity: item?.lt_remaining_capacity ?? 0,

//       // ALL weekly slots selected for this tutor.
//       // More slots are added by tapping other slot cards.
//       slots: [{ day: itemDay, time: itemTime }],

//       day: itemDay,
//       time: itemTime,
//       is_available: true,
//       availability_message: item?.availability_message || "Available",
//     };

//     setSelectedTutors((previous) => [...previous, tutorObject]);
//     setSelectedRequestDay(itemDay);
//     setSelectedRequestTime(itemTime);
//   };

//   // ======================================================
//   // MODAL HELPERS
//   // ======================================================


//   const resetLearningFields = () => {
//     setLearningMode("FullTime");
//     setLearningDuration("");
//     setLearningDurationUnit("Weeks");

//   };

//   const openRequestModal = () => {
//     if (selectedTutors.length === 0) {
//       Alert.alert("Select Tutor", "Please select at least one tutor.");
//       return;
//     }

//     const invalidTutor = selectedTutors.find(
//       (tutor) =>
//         !tutor?.tutor_id ||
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
//         "Missing Slots",
//         `Your plan requires exactly ${requiredSlots} slot(s) per week for ${invalidTutor?.tutor_name || "each tutor"}. Currently selected: ${(invalidTutor?.slots || []).length}.`
//       );
//       return;
//     }

//     resetLearningFields();
//     setRequestModal(true);
//   };

//   const closeRequestModal = () => {
//     if (requestLoading) return;

//     setRequestModal(false);
//     resetLearningFields();
//   };

//   // ======================================================
//   // SEND REQUEST
//   // ======================================================

  
// const sendRequest = async () => {
//   if (requestLoading) return;

//   try {
//     // =====================================
//     // STEP 1: BASIC VALIDATION
//     // =====================================

//     if (!selectedTutors.length) {
//       Alert.alert("Validation Error", "Please select at least one tutor.");
//       return;
//     }

//     if (!courseId) {
//       Alert.alert("Validation Error", "Course is not selected.");
//       return;
//     }

//     if (!selectedRequestDay || !selectedRequestTime) {
//       Alert.alert("Validation Error", "Please select a valid day and time.");
//       return;
//     }

//     // Each tutor must carry exactly the number of
//     // weekly slots required by the enrolled plan.

//     const invalidSlotTutor = selectedTutors.find(
//       (tutor) =>
//         !Array.isArray(tutor.slots) ||
//         tutor.slots.length !== requiredSlots ||
//         tutor.slots.some(
//           (slot) =>
//             !String(slot?.day || "").trim() ||
//             !String(slot?.time || "").trim()
//         )
//     );

//     if (invalidSlotTutor) {
//       Alert.alert(
//         "Validation Error",
//         `Exactly ${requiredSlots} slot(s) per week are required for ${invalidSlotTutor?.tutor_name || "a selected tutor"}.`
//       );
//       return;
//     }

//     if (!learningMode) {
//       Alert.alert("Validation Error", "Learning mode is required.");
//       return;
//     }

//     // =====================================
//     // STEP 2: LEARNING MODE VALIDATION
//     // =====================================

//     let durationValue = null;
//     let durationUnitValue = null;

//     if (learningMode === "SpecificTime") {
//       const duration = Number(learningDuration);

//       if (
//         !String(learningDuration).trim() ||
//         !Number.isFinite(duration) ||
//         duration <= 0
//       ) {
//         Alert.alert(
//           "Validation Error",
//           "Please enter a valid learning duration."
//         );
//         return;
//       }

//       if (!DURATION_UNITS.includes(learningDurationUnit)) {
//         Alert.alert("Validation Error", "Please select a valid duration unit.");
//         return;
//       }

//       durationValue = duration;
//       durationUnitValue = learningDurationUnit;
//     }

//     // =====================================
//     // STEP 3: VALIDATE TUTOR IDS
//     // =====================================

//     const tutorIds = [
//       ...new Set(
//         selectedTutors
//           .map((tutor) => Number(tutor.tutor_id))
//           .filter((id) => Number.isInteger(id) && id > 0)
//       ),
//     ];

//     if (!tutorIds.length) {
//       Alert.alert("Validation Error", "No valid tutor was selected.");
//       return;
//     }

//     // The backend uses the plan saved at course enrollment.

//     // =====================================
//     // STEP 5: CREATE BACKEND REQUEST BODY
//     // =====================================

//     const requestBody = {
//       course_id: Number(courseId),
//       tutor_requests: selectedTutors.map((tutor) => ({
//         tutor_id: Number(tutor.tutor_id),

//         // Primary slot = first selected slot
//         day: String(tutor.slots[0].day).trim(),
//         time: String(tutor.slots[0].time).trim(),

//         // ALL weekly slots selected for this tutor
//         slots: (tutor.slots || []).map((slot) => ({
//           day: String(slot.day).trim(),
//           time: String(slot.time).trim(),
//         })),
//       })),

//       learning_mode: learningMode,

//       learning_duration: durationValue,

//       learning_duration_unit: durationUnitValue,

//     };

//     console.log(
//       "CREATE TUTOR REQUEST BODY:",
//       JSON.stringify(requestBody, null, 2)
//     );

//     // =====================================
//     // STEP 6: AUTHENTICATION
//     // =====================================

//     const token = await AsyncStorage.getItem("token");

//     if (!token) {
//       Alert.alert(
//         "Authentication Error",
//         "Your login session has expired. Please login again."
//       );
//       return;
//     }

//     // =====================================
//     // STEP 7: SEND REQUEST
//     // =====================================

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
//       data = responseText ? JSON.parse(responseText) : {};
//     } catch (error) {
//       data = {
//         message: responseText || "Invalid server response.",
//       };
//     }

//     console.log("CREATE REQUEST STATUS:", response.status);
//     console.log("CREATE REQUEST RESPONSE:", data);

//     // =====================================
//     // STEP 8: SUCCESS RESPONSE
//     // =====================================

//     if (response.ok && data?.success !== false) {
//       const totalTutors = data?.total_tutors ?? tutorIds.length;

//       setRequestModal(false);

//       setSelectedTutors([]);
//       setSelectedRequestDay("");
//       setSelectedRequestTime("");

//       resetLearningFields();

//       let successMessage =
//         data?.message || "Tutor request created successfully.";

//       successMessage += `\n\nRequest Group ID: ${
//         data?.request_group_id ?? "N/A"
//       }`;

//       successMessage += `\nRequest ID: ${
//         data?.request_id ?? "N/A"
//       }`;

//       successMessage += `\n\nTotal Tutors: ${totalTutors}`;

//       successMessage += `\n\nCourse Plan: ${
//         data?.plan_type || planType
//       }`;

//       successMessage += `\nOriginal Duration: ${
//         data?.original_duration_weeks ?? "N/A"
//       } weeks`;

//       successMessage += `\nOriginal Classes Per Week: ${
//         data?.original_classes_per_week ?? "N/A"
//       }`;

//       successMessage += `\nRequested Duration: ${
//         data?.requested_duration_weeks ?? "N/A"
//       } weeks`;

//       successMessage += `\nRequested Classes Per Week: ${
//         data?.requested_classes_per_week ?? "N/A"
//       }`;

//       successMessage += `\nTotal Classes: ${
//         data?.total_classes ?? "N/A"
//       }`;

//       successMessage += `\n\nStart Date: ${
//         data?.start_date ?? "N/A"
//       }`;

//       if (data?.current_tutor_id) {
//         successMessage += `\n\nFirst Tutor ID: ${data.current_tutor_id}`;
//       }

//       if (data?.response_deadline) {
//         successMessage += "\nFirst tutor has 2 minutes to accept.";
//       }

//       Alert.alert(
//         "Request Sent Successfully",
//         successMessage,
//         [
//           {
//             text: "OK",
//             onPress: () => {
//               fetchTutors(sortBy);
//             },
//           },
//         ]
//       );

//       return;
//     }

//     // =====================================
//     // STEP 9: BACKEND VALIDATION ERRORS
//     // =====================================

//     const serverMessage =
//       data?.message ||
//       data?.error ||
//       data?.title ||
//       data?.detail ||
//       `Server returned HTTP ${response.status}.`;

//     let additionalMessage = "";

//     if (data?.request_group_id) {
//       additionalMessage +=
//         `\n\nRequest Group ID: ${data.request_group_id}`;
//     }

//     if (data?.original_total_classes != null) {
//       additionalMessage +=
//         `\n\nOriginal Total Classes: ${data.original_total_classes}`;
//     }

//     if (data?.requested_total_classes != null) {
//       additionalMessage +=
//         `\nRequested Total Classes: ${data.requested_total_classes}`;
//     }

//     if (
//       Array.isArray(data?.missing_tutor_ids) &&
//       data.missing_tutor_ids.length > 0
//     ) {
//       additionalMessage +=
//         `\n\nMissing Tutor IDs: ${data.missing_tutor_ids.join(", ")}`;
//     }

//     if (data?.error) {
//       additionalMessage += `\n\nDetails: ${data.error}`;
//     }

//     Alert.alert(
//       `Request Failed (${response.status})`,
//       `${serverMessage}${additionalMessage}`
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


//   // ======================================================
//   // FLATTEN BACKEND RESPONSE
//   //
//   // Backend: one object per tutor with common_slots[].
//   // Backend already keeps only tutors having at least one
//   // available slot, but it can also return non-available
//   // slots (reschedule/preschedule), so only is_available
//   // slots are shown. Backend sort order is preserved.
//   // ======================================================

//   const flattenedTutors = tutorsData.flatMap((tutor) => {
//     const slots = Array.isArray(tutor?.common_slots) ? tutor.common_slots : [];

//     return slots
//       .filter(
//         (slot) =>
//           slot?.is_available === true &&
//           String(slot?.day || "").trim() !== "" &&
//           String(slot?.time || "").trim() !== ""
//       )
//       .map((slot, index) => {
//         const day = String(slot.day).trim();
//         const time = String(slot.time).trim();

//         return {
//           id: `${tutor.tutor_id}-${day}-${time}-${
//             slot.lt_room_id ?? "room"
//           }-${index}`,

//           // TUTOR
//           tutor_id: tutor?.tutor_id,
//           tutor_name: tutor?.tutor_name || "Tutor",
//           location: tutor?.location || "",
//           qualification: tutor?.qualification || "",
//           experience: tutor?.experience ?? "",
//           teaching_mode: tutor?.teaching_mode || "Non-Visiting",

//           // COURSE
//           course_id: tutor?.course_id ?? Number(courseId),
//           institute: tutor?.institute || "",
//           grade: tutor?.grade || "",
//           lab_completed: tutor?.lab_completed ?? null,
//           previous_teachers: Array.isArray(tutor?.previous_teachers)
//             ? tutor.previous_teachers
//             : [],
//           programming_languages: Array.isArray(tutor?.programming_languages)
//             ? tutor.programming_languages
//             : [],

//           // PAYMENT / FEEDBACK
//           hourly_rate: tutor?.hourly_rate ?? 0,
//           average_rating: tutor?.average_rating ?? 0,
//           total_reviews: tutor?.total_reviews ?? 0,

//           // SLOT
//           day,
//           time,
//           is_available: true,
//           availability_message: slot?.availability_message || "Available",

//           // LT ROOM
//           lt_room_id: slot?.lt_room_id ?? null,
//           lt_room_name: slot?.lt_room_name || "LT Room",
//           lt_room_capacity: slot?.lt_room_capacity ?? 0,
//           lt_booked_count: slot?.lt_booked_count ?? 0,
//           lt_remaining_capacity: slot?.lt_remaining_capacity ?? 0,
//         };
//       });
//   });

//   // ======================================================
//   // SEARCH FILTER
//   // Supports tutor name, previous teacher name,
//   // institute, qualification, programming language,
//   // previous teacher institute and study year.
//   // ======================================================

//   const searchText = String(search || "").trim().toLowerCase();

//   const filteredTutors = flattenedTutors.filter((item) => {
//     if (!searchText) return true;

//     const tutorName = String(item?.tutor_name || "").toLowerCase();
//     const institute = String(item?.institute || "").toLowerCase();
//     const qualification = String(item?.qualification || "").toLowerCase();

//     const languages = (
//       Array.isArray(item?.programming_languages)
//         ? item.programming_languages
//         : []
//     )
//       .map((language) => String(language?.language_name || "").toLowerCase())
//       .join(" ");

//     const previousTeachers = Array.isArray(item?.previous_teachers)
//       ? item.previous_teachers
//       : [];

//     const previousTeacherMatches = previousTeachers.some((teacher) => {
//       const teacherName = String(teacher?.teacher_name || "").toLowerCase();
//       const teacherInstitute = String(teacher?.institute || "").toLowerCase();
//       const studyYear = String(teacher?.study_year || "").toLowerCase();
//       const description = String(teacher?.description || "").toLowerCase();

//       return (
//         teacherName.includes(searchText) ||
//         teacherInstitute.includes(searchText) ||
//         studyYear.includes(searchText) ||
//         description.includes(searchText)
//       );
//     });

//     return (
//       tutorName.includes(searchText) ||
//       institute.includes(searchText) ||
//       qualification.includes(searchText) ||
//       languages.includes(searchText) ||
//       previousTeacherMatches
//     );
//   });

//   // ======================================================
//   // SORT BUTTON
//   // ======================================================

//   const renderSortButton = (option) => {
//     const active = sortBy === option.key;

//     return (
//       <TouchableOpacity
//         key={option.key}
//         activeOpacity={0.8}
//         style={[styles.sortButton, active && styles.sortButtonActive]}
//         onPress={() => {
//           if (sortBy === option.key) return;
//           setSortBy(option.key);
//         }}
//       >
//         <Text
//           style={[styles.sortButtonText, active && styles.sortButtonTextActive]}
//         >
//           {option.label}
//         </Text>
//       </TouchableOpacity>
//     );
//   };

//   // ======================================================
//   // RENDER TUTOR
//   // ======================================================

//   const renderTutor = ({ item }) => {
//     const selected = isSlotSelected(item);
//     const recommended =
//       Number(item?.tutor_id) === Number(recommendedTutorId);

//     const tutorSelected = isTutorSelected(item?.tutor_id);

//     const tutorSelectedSlots = getTutorSelectedSlots(item?.tutor_id);

//     const rating = getRating(item);
//     const reviews = getReviewCount(item);
//     const institute = getInstitute(item);
//     const grade = getGrade(item);
//     const hourlyRate = getHourlyRate(item);
//     const roomCapacity = getRoomCapacity(item);
//     const bookedCount = getBookedCount(item);
//     const remainingCapacity = getRemainingCapacity(item);

//     const labCompleted = parseBoolean(item?.lab_completed);
//     const languages = Array.isArray(item?.programming_languages)
//       ? item.programming_languages
//       : [];
//     const previousTeachers = Array.isArray(item?.previous_teachers)
//       ? item.previous_teachers
//       : [];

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

//         {/* HEADER */}
//         <View style={styles.cardHeader}>
//           <View style={styles.avatarContainer}>
//             <Text style={styles.avatarText}>
//               {item?.tutor_name ? item.tutor_name.charAt(0).toUpperCase() : "T"}
//             </Text>
//           </View>

//           <View style={styles.headerInfo}>
//             <Text style={styles.tutorName} numberOfLines={1}>
//               {item?.tutor_name || "Tutor"}
//             </Text>

//             <View style={styles.ratingRow}>
//               <Icon name="star" size={16} color="#F59E0B" />
//               <Text style={styles.ratingVal}>{rating.toFixed(1)}</Text>
//               <Text style={styles.reviewCount}>({reviews} reviews)</Text>
//             </View>
//           </View>

//           <View style={[styles.checkbox, selected && styles.checkboxSelected]}>
//             {selected && <Icon name="check" size={18} color="#FFFFFF" />}
//           </View>
//         </View>

//         {/* INSTITUTE / GRADE */}
//         <View style={styles.tutorInfoRow}>
//           <View style={styles.infoItem}>
//             <Icon name="school" size={15} color="#64748B" />
//             <Text style={styles.infoText} numberOfLines={1}>
//               {institute}
//             </Text>
//           </View>

//           <View style={styles.infoItem}>
//             <Icon name="grade" size={15} color="#64748B" />
//             <Text style={styles.infoText}>Grade: {grade}</Text>
//           </View>
//         </View>

//         {/* QUALIFICATION / EXPERIENCE */}
//         <View style={styles.tutorInfoRow}>
//           <View style={styles.infoItem}>
//             <Icon name="workspace-premium" size={15} color="#64748B" />
//             <Text style={styles.infoText} numberOfLines={1}>
//               {item?.qualification || "Qualification unavailable"}
//             </Text>
//           </View>

//           <View style={styles.infoItem}>
//             <Icon name="work" size={15} color="#64748B" />
//             <Text style={styles.infoText} numberOfLines={1}>
//               {item?.experience !== "" && item?.experience != null
//                 ? `${item.experience} years`
//                 : "Experience N/A"}
//             </Text>
//           </View>
//         </View>

//         {/* LAB COMPLETED */}
//         {labCompleted !== null && (
//           <View style={styles.labRow}>
//             <Icon
//               name={labCompleted ? "check-circle" : "cancel"}
//               size={16}
//               color={labCompleted ? "#16A34A" : "#94A3B8"}
//             />
//             <Text
//               style={[
//                 styles.labText,
//                 { color: labCompleted ? "#15803D" : "#64748B" },
//               ]}
//             >
//               {labCompleted ? "Lab completed" : "Lab not completed"}
//             </Text>
//           </View>
//         )}

//         {/* PROGRAMMING LANGUAGES */}
//         {languages.length > 0 && (
//           <View style={styles.chipsSection}>
//             <Text style={styles.chipsLabel}>Programming Languages</Text>
//             <View style={styles.chipsWrap}>
//               {languages.map((lang, index) => (
//                 <View
//                   key={`${lang?.language_id ?? index}-${index}`}
//                   style={styles.languageChip}
//                 >
//                   <Text style={styles.languageChipText}>
//                     {lang?.language_name || "Language"}
//                   </Text>
//                 </View>
//               ))}
//             </View>
//           </View>
//         )}

//         {/* PREVIOUS TEACHERS */}
//         {previousTeachers.length > 0 && (
//           <View style={styles.chipsSection}>
//             <Text style={styles.chipsLabel}>Previous Teachers</Text>
//             {previousTeachers.slice(0, 3).map((teacher, index) => (
//               <View
//                 key={`${teacher?.previous_teacher_id ?? index}-${index}`}
//                 style={styles.previousTeacherRow}
//               >
//                 <Icon name="person-outline" size={14} color="#64748B" />
//                 <Text style={styles.previousTeacherText} numberOfLines={1}>
//                   {teacher?.teacher_name || "Teacher"}
//                   {teacher?.institute ? ` • ${teacher.institute}` : ""}
//                   {teacher?.study_year ? ` • ${teacher.study_year}` : ""}
//                 </Text>
//               </View>
//             ))}
//             {previousTeachers.length > 3 && (
//               <Text style={styles.moreText}>
//                 +{previousTeachers.length - 3} more
//               </Text>
//             )}
//           </View>
//         )}

//         {/* PAYMENT */}
//         <View style={styles.feeRow}>
//           <Icon name="payments" size={17} color={PRIMARY_COLOR} />
//           <Text style={styles.feeText}>Rs. {hourlyRate} / hour</Text>
//         </View>

//         {/* LOCATION */}
//         <View style={styles.locationContainer}>
//           <View style={styles.metaRow}>
//             <Icon name="place" size={17} color="#64748B" />
//             <Text style={styles.metaText} numberOfLines={2}>
//               {item?.location || "Tutor location unavailable"}
//             </Text>
//           </View>

//           <View style={styles.modeBadge}>
//             <Icon name="home" size={14} color={PRIMARY_COLOR} />
//             <Text style={styles.modeBadgeText}>Non-Visiting</Text>
//           </View>
//         </View>

//         {/* LT ROOM */}
//         <View style={styles.ltRoomCard}>
//           <View style={styles.ltRoomHeader}>
//             <View style={styles.ltRoomTitleRow}>
//               <Icon name="meeting-room" size={18} color={PRIMARY_COLOR} />
//               <Text style={styles.ltRoomTitle}>
//                 {item?.lt_room_name || "LT Room"}
//               </Text>
//             </View>

//             <View style={styles.ltAvailableBadge}>
//               <View style={styles.ltAvailableDot} />
//               <Text style={styles.ltAvailableText}>Available</Text>
//             </View>
//           </View>

//           <View style={styles.ltRoomStats}>
//             <View style={styles.ltRoomStat}>
//               <Icon name="groups" size={16} color="#64748B" />
//               <Text style={styles.ltRoomStatText}>
//                 Capacity: {roomCapacity}
//               </Text>
//             </View>

//             <View style={styles.ltRoomStat}>
//               <Icon name="person" size={16} color="#64748B" />
//               <Text style={styles.ltRoomStatText}>Booked: {bookedCount}</Text>
//             </View>

//             <View style={styles.ltRoomStat}>
//               <Icon name="event-seat" size={16} color={PRIMARY_COLOR} />
//               <Text style={styles.ltRoomRemainingText}>
//                 Remaining: {remainingCapacity}
//               </Text>
//             </View>
//           </View>
//         </View>

//         {/* PLAN PROGRESS */}
//         {tutorSelected && (
//           <View style={styles.planProgressRow}>
//             <Icon name="event-available" size={16} color={PRIMARY_COLOR} />
//             <Text style={styles.planProgressText}>
//               Selected slots: {tutorSelectedSlots.length} / {requiredSlots}{" "}
//               per week
//             </Text>
//           </View>
//         )}

//         {/* SLOT */}
//         <View
//           style={[
//             styles.slotCardAvailable,
//             selected && styles.slotCardSelected,
//           ]}
//         >
//           <View style={styles.slotHeaderRow}>
//             <View style={styles.statusBadge}>
//               <View style={styles.statusDot} />
//               <Text style={styles.statusText}>
//                 {selected ? "Slot Selected" : "Available Slot"}
//               </Text>
//             </View>
//           </View>

//           <View style={styles.slotDetailGrid}>
//             <View style={styles.slotDetailItem}>
//               <Icon name="event" size={16} color="#475569" />
//               <Text style={styles.slotDetailText}>{item?.day}</Text>
//             </View>

//             <View style={styles.slotDetailItem}>
//               <Icon name="schedule" size={16} color="#475569" />
//               <Text style={styles.slotDetailText}>{item?.time}</Text>
//             </View>
//           </View>

//           <Text style={styles.availabilityMessage}>
//             {item?.availability_message || "LT room is available for this slot."}
//           </Text>
//         </View>

//         {/* SELECT BUTTON */}
//         <TouchableOpacity
//           style={[
//             styles.requestButton,
//             selected && styles.requestButtonSelected,
//           ]}
//           activeOpacity={0.8}
//           onPress={() => toggleTutorSelection(item)}
//         >
//           <Icon
//             name={selected ? "check-circle" : "add-circle-outline"}
//             size={18}
//             color="#FFFFFF"
//           />
//           <Text style={styles.requestButtonText}>
//             {selected
//               ? "Slot Selected (tap to remove)"
//               : tutorSelected
//               ? `Add Slot (${tutorSelectedSlots.length}/${requiredSlots})`
//               : "Select Slot"}
//           </Text>
//         </TouchableOpacity>
//       </View>
//     );
//   };

//   // ======================================================
//   // MAIN UI
//   // ======================================================

//   return (
//     <SafeAreaView style={styles.container}>
//       <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />

//       {/* TOP BAR */}
//       <View style={styles.topBar}>
//         <TouchableOpacity
//           style={styles.backButton}
//           onPress={() => navigation.goBack()}
//           hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
//         >
//           <Icon name="arrow-back" size={22} color="#0F172A" />
//         </TouchableOpacity>

//         <View style={styles.titleContainer}>
//           <Text style={styles.headerSubtitle}>NON-VISITING TUTOR</Text>
//           <Text style={styles.headerTitle} numberOfLines={1}>
//             {courseName || "Available Tutors"}
//           </Text>
//         </View>

//         <View style={{ width: 40 }} />
//       </View>

//       {/* MODE INFORMATION */}
//       <View style={styles.modeInformation}>
//         <View style={styles.modeInformationIcon}>
//           <Icon name="home" size={18} color={PRIMARY_COLOR} />
//         </View>

//         <View style={styles.modeInformationTextContainer}>
//           <Text style={styles.modeInformationTitle}>Non-Visiting Learning</Text>
//           <Text style={styles.modeInformationText}>
//             You will attend your class at the tutor's location in an available
//             LT room.
//           </Text>
//         </View>
//       </View>

//       {recommendedTutorId ? (
//         <View style={styles.recommendationBanner}>
//           <Icon name="star" size={19} color="#F59E0B" />
//           <View style={styles.recommendationTextContainer}>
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

//         <View style={styles.planBannerTextContainer}>
//           <Text style={styles.planBannerTitle}>
//             {planTypeState === "Accelerated"
//               ? "Fast Track Plan"
//               : "Normal Plan"}{" "}
//             · select {requiredSlots} slot{requiredSlots > 1 ? "s" : ""} per
//             tutor
//           </Text>

//           <Text style={styles.planBannerText}>
//             Only tutors with at least {requiredSlots} common free weekly slot
//             {requiredSlots > 1 ? "s" : ""} are shown. Tap {requiredSlots}{" "}
//             common slot{requiredSlots > 1 ? "s" : ""} on a tutor card to build
//             the weekly schedule, then send the request.
//           </Text>
//         </View>
//       </View>

//       {/* SEARCH */}
//       <View style={styles.searchSection}>
//         <View style={styles.searchInputContainer}>
//           <Icon name="search" size={20} color="#94A3B8" />

//           <TextInput
//             placeholder="Search tutor, previous tutor, institute..."
//             placeholderTextColor="#94A3B8"
//             value={search}
//             onChangeText={setSearch}
//             style={styles.searchInput}
//             clearButtonMode="while-editing"
//           />

//           {search.length > 0 && Platform.OS !== "ios" && (
//             <TouchableOpacity onPress={() => setSearch("")}>
//               <Icon name="close" size={18} color="#94A3B8" />
//             </TouchableOpacity>
//           )}
//         </View>
//       </View>

//       {/* SORT */}
//       <View style={styles.sortSection}>
//         <Text style={styles.sortLabel}>Sort by:</Text>
//         <View style={styles.sortButtonsRow}>
//           {SORT_OPTIONS.map(renderSortButton)}
//         </View>
//       </View>

//       {/* SELECTED TUTOR SUMMARY */}
//       {selectedTutors.length > 0 && (
//         <View style={styles.selectionBar}>
//           <View style={styles.selectionInfo}>
//             <View style={styles.selectionCountCircle}>
//               <Text style={styles.selectionCountText}>
//                 {selectedTutors.length}
//               </Text>
//             </View>

//             <View style={styles.selectionTextContainer}>
//               <Text style={styles.selectionTitle}>
//                 Tutor{selectedTutors.length === 1 ? "" : "s"} Selected
//               </Text>

//               <Text style={styles.selectionSubtitle} numberOfLines={1}>
//                 {requiredSlots} slot(s) per week per tutor
//               </Text>
//             </View>
//           </View>

//           <View style={styles.selectionActions}>
//             <TouchableOpacity
//               onPress={clearSelectedTutors}
//               style={styles.clearButton}
//             >
//               <Icon name="clear" size={18} color="#64748B" />
//             </TouchableOpacity>

//             <TouchableOpacity
//               onPress={openRequestModal}
//               style={styles.continueButton}
//             >
//               <Text style={styles.continueButtonText}>Continue</Text>
//               <Icon name="arrow-forward" size={17} color="#FFFFFF" />
//             </TouchableOpacity>
//           </View>
//         </View>
//       )}

//       {/* TUTOR LIST */}
//       {loading ? (
//         <View style={styles.centerContainer}>
//           <ActivityIndicator size="large" color={PRIMARY_COLOR} />
//           <Text style={styles.loadingText}>Finding available tutors...</Text>
//         </View>
//       ) : (
//         <FlatList
//           data={filteredTutors}
//           keyExtractor={(item) => String(item.id)}
//           renderItem={renderTutor}
//           extraData={selectedTutors}
//           contentContainerStyle={[
//             styles.listContent,
//             selectedTutors.length > 0 && styles.listContentWithSelection,
//           ]}
//           showsVerticalScrollIndicator={false}
//           keyboardShouldPersistTaps="handled"
//           ListEmptyComponent={
//             <View style={styles.emptyContainer}>
//               <View style={styles.emptyIconCircle}>
//                 <Icon name="meeting-room" size={32} color="#94A3B8" />
//               </View>

//               <Text style={styles.emptyTitle}>No Tutors Available</Text>

//               <Text style={styles.emptySubtext}>
//                 {search
//                   ? "No tutor matches your search."
//                   : emptyMessage || DEFAULT_EMPTY_MESSAGE}
//               </Text>
//             </View>
//           }
//         />
//       )}

//       {/* REQUEST MODAL */}
//       <Modal
//         visible={requestModal}
//         transparent
//         animationType="fade"
//         onRequestClose={closeRequestModal}
//       >
//         <View style={styles.modalOverlay}>
//           <View style={styles.modalCard}>
//             {/* MODAL HEADER */}
//             <View style={styles.modalHeader}>
//               <View style={styles.modalHeaderTextContainer}>
//                 <Text style={styles.modalHeaderTitle}>Class Request</Text>
//                 <Text style={styles.modalHeaderSubtitle}>
//                   {selectedTutors.length} tutor
//                   {selectedTutors.length === 1 ? "" : "s"} selected
//                 </Text>
//               </View>

//               <TouchableOpacity
//                 onPress={closeRequestModal}
//                 disabled={requestLoading}
//                 style={styles.modalCloseButton}
//               >
//                 <Icon name="close" size={20} color="#64748B" />
//               </TouchableOpacity>
//             </View>

//             <ScrollView
//               showsVerticalScrollIndicator={false}
//               keyboardShouldPersistTaps="handled"
//               contentContainerStyle={styles.modalBody}
//             >
//               {/* SELECTED TUTORS */}
//               <Text style={styles.fieldLabel}>Selected Tutors</Text>

//               <View style={styles.selectedTutorsContainer}>
//                 {selectedTutors.map((tutor, index) => (
//                   <View
//                     key={`${tutor.tutor_id}-${index}`}
//                     style={styles.selectedTutorRow}
//                   >
//                     <View style={styles.selectedTutorAvatar}>
//                       <Text style={styles.selectedTutorAvatarText}>
//                         {tutor?.tutor_name
//                           ? tutor.tutor_name.charAt(0).toUpperCase()
//                           : "T"}
//                       </Text>
//                     </View>

//                     <View style={styles.selectedTutorInfo}>
//                       <Text style={styles.selectedTutorName} numberOfLines={1}>
//                         {tutor.tutor_name}
//                       </Text>

//                       <Text
//                         style={styles.selectedTutorDetails}
//                         numberOfLines={1}
//                       >
//                         {tutor.institute || "Institute unavailable"}
//                       </Text>

//                       <Text style={styles.selectedTutorRoom} numberOfLines={1}>
//                         {tutor.lt_room_name || "LT Room"} • Remaining:{" "}
//                         {tutor.lt_remaining_capacity}
//                       </Text>

//                       {(tutor.slots || []).map((slot, slotIndex) => (
//                         <Text
//                           key={`${slot.day}-${slot.time}-${slotIndex}`}
//                           style={styles.selectedTutorDetails}
//                         >
//                           Slot {slotIndex + 1}: {slot.day} • {slot.time}
//                         </Text>
//                       ))}
//                     </View>

//                     <TouchableOpacity
//                       disabled={requestLoading}
//                       onPress={() => removeTutorCompletely(tutor.tutor_id)}
//                       style={styles.removeTutorButton}
//                     >
//                       <Icon name="close" size={18} color="#64748B" />
//                     </TouchableOpacity>
//                   </View>
//                 ))}
//               </View>

//               {/* SELECTED SLOTS */}
//               <View style={styles.summaryCard}>
//                 <Text style={styles.summaryTitle}>
//                   Weekly Schedule ({requiredSlots} slot
//                   {requiredSlots > 1 ? "s" : ""} per week per tutor)
//                 </Text>

//                 {selectedTutors.map((tutor, tutorIndex) => (
//                   <View
//                     key={`${tutor.tutor_id}-${tutorIndex}`}
//                     style={{ marginTop: 6 }}
//                   >
//                     <View style={styles.summaryRow}>
//                       <Icon name="person" size={16} color={PRIMARY_COLOR} />
//                       <Text style={styles.summaryText}>
//                         {tutorIndex + 1}. {tutor.tutor_name}
//                       </Text>
//                     </View>

//                     {(tutor.slots || []).map((slot, slotIndex) => (
//                       <View
//                         key={`${slot.day}-${slot.time}-${slotIndex}`}
//                         style={[styles.summaryRow, { marginLeft: 22 }]}
//                       >
//                         <Text style={styles.summaryText}>
//                           Slot {slotIndex + 1}: {slot.day} • {slot.time}
//                         </Text>
//                       </View>
//                     ))}
//                   </View>
//                 ))}

//                 <View style={styles.summaryModeRow}>
//                   <Icon name="home" size={16} color={PRIMARY_COLOR} />
//                   <Text style={styles.summaryModeText}>
//                     Student will visit the tutor's location
//                   </Text>
//                 </View>

//                 <View style={styles.summaryModeRow}>
//                   <Icon name="meeting-room" size={16} color={PRIMARY_COLOR} />
//                   <Text style={styles.summaryModeText}>
//                     LT room availability confirmed
//                   </Text>
//                 </View>
//               </View>

//               {/* INFO */}
//               <View style={styles.infoNotice}>
//                 <Icon name="info-outline" size={18} color={PRIMARY_COLOR} />
//                 <Text style={styles.infoNoticeText}>
//                   The first selected tutor will receive your request first. If
//                   the tutor does not accept within 2 minutes, the request can
//                   move to the next selected tutor.
//                 </Text>
//               </View>

//               {/* ===================================== */}
//               {/* LEARNING MODE */}
//               {/* ===================================== */}

//               {/* <Text style={styles.fieldLabel}>Learning Mode</Text>

//               <View style={styles.segmentedControl}>
//                 <TouchableOpacity
//                   style={[
//                     styles.segmentButton,
//                     learningMode === "FullTime" && styles.segmentButtonActive,
//                   ]}
//                   onPress={() => setLearningMode("FullTime")}
//                   disabled={requestLoading}
//                 >
//                   <Text
//                     style={[
//                       styles.segmentText,
//                       learningMode === "FullTime" && styles.segmentTextActive,
//                     ]}
//                   >
//                     Full Time
//                   </Text>
//                 </TouchableOpacity>

//                 <TouchableOpacity
//                   style={[
//                     styles.segmentButton,
//                     learningMode === "SpecificTime" &&
//                       styles.segmentButtonActive,
//                   ]}
//                   onPress={() => setLearningMode("SpecificTime")}
//                   disabled={requestLoading}
//                 >
//                   <Text
//                     style={[
//                       styles.segmentText,
//                       learningMode === "SpecificTime" &&
//                         styles.segmentTextActive,
//                     ]}
//                   >
//                     Specific Time
//                   </Text>
//                 </TouchableOpacity>
//               </View> */}

//               {/* DURATION */}
//               {/* {learningMode === "SpecificTime" && (
//                 <View style={styles.durationSection}>
//                   <Text style={styles.fieldLabel}>Duration Value</Text>

//                   <View style={styles.textInputWrapper}>
//                     <Icon
//                       name="timer"
//                       size={18}
//                       color="#94A3B8"
//                       style={{ marginRight: 8 }}
//                     />

//                     <TextInput
//                       placeholder="e.g. 4"
//                       placeholderTextColor="#94A3B8"
//                       keyboardType="numeric"
//                       value={learningDuration}
//                       onChangeText={setLearningDuration}
//                       style={styles.modalTextInput}
//                       editable={!requestLoading}
//                     />
//                   </View>

//                   <Text style={[styles.fieldLabel, { marginTop: 14 }]}>
//                     Duration Unit
//                   </Text>

//                   <View style={styles.unitChipContainer}>
//                     {DURATION_UNITS.map((unit) => {
//                       const isSelected = learningDurationUnit === unit;

//                       return (
//                         <TouchableOpacity
//                           key={unit}
//                           style={[
//                             styles.unitChip,
//                             isSelected && styles.unitChipSelected,
//                           ]}
//                           onPress={() => setLearningDurationUnit(unit)}
//                           disabled={requestLoading}
//                         >
//                           <Text
//                             style={[
//                               styles.unitChipText,
//                               isSelected && styles.unitChipTextSelected,
//                             ]}
//                           >
//                             {unit}
//                           </Text>
//                         </TouchableOpacity>
//                       );
//                     })}
//                   </View>
//                 </View>
//               )} */}

//               <Text style={styles.fieldLabel}>Enrolled course plan</Text>
//               <Text style={{ color: "#64748B", fontSize: 13, marginBottom: 12 }}>
//                 {planType === "Accelerated" ? "Fast track" : "Normal"}: {planWeeks} weeks · {planClassesPerWeek} class(es) per week · 16 classes total. The saved plan will be used. Matching weekly availability is required.
//               </Text>

//               {/* MODAL ACTIONS */}
//               <View style={styles.modalActions}>
//                 <TouchableOpacity
//                   disabled={requestLoading}
//                   style={[
//                     styles.submitButton,
//                     requestLoading && styles.disabledButton,
//                   ]}
//                   onPress={sendRequest}
//                 >
//                   {requestLoading ? (
//                     <ActivityIndicator size="small" color="#FFFFFF" />
//                   ) : (
//                     <>
//                       <Icon
//                         name="send"
//                         size={17}
//                         color="#FFFFFF"
//                         style={{ marginRight: 7 }}
//                       />
//                       <Text style={styles.submitButtonText}>
//                         Send Request to {selectedTutors.length} Tutor
//                         {selectedTutors.length === 1 ? "" : "s"}
//                       </Text>
//                     </>
//                   )}
//                 </TouchableOpacity>

//                 <TouchableOpacity
//                   disabled={requestLoading}
//                   style={styles.cancelButton}
//                   onPress={closeRequestModal}
//                 >
//                   <Text style={styles.cancelButtonText}>Cancel</Text>
//                 </TouchableOpacity>
//               </View>
//             </ScrollView>
//           </View>
//         </View>
//       </Modal>
//     </SafeAreaView>
//   );
// };

// // ======================================================
// // STYLES
// // ======================================================

// const styles = StyleSheet.create({
//   container: {
//     flex: 1,
//     backgroundColor: "#F8FAFC",
//   },

//   // TOP BAR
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

//   titleContainer: {
//     alignItems: "center",
//     flex: 1,
//   },

//   headerSubtitle: {
//     fontSize: 10,
//     fontWeight: "700",
//     color: PRIMARY_COLOR,
//     textTransform: "uppercase",
//     letterSpacing: 0.6,
//   },

//   headerTitle: {
//     fontSize: 16,
//     fontWeight: "700",
//     color: "#0F172A",
//     marginTop: 2,
//   },

//   // MODE INFORMATION
//   modeInformation: {
//     marginHorizontal: 16,
//     marginTop: 12,
//     padding: 11,
//     borderRadius: 12,
//     backgroundColor: "#F0FDFA",
//     borderWidth: 1,
//     borderColor: "#CCFBF1",
//     flexDirection: "row",
//     alignItems: "center",
//   },

//   modeInformationIcon: {
//     width: 34,
//     height: 34,
//     borderRadius: 17,
//     backgroundColor: "#FFFFFF",
//     alignItems: "center",
//     justifyContent: "center",
//   },

//   modeInformationTextContainer: {
//     flex: 1,
//     marginLeft: 9,
//   },

//   modeInformationTitle: {
//     fontSize: 12,
//     fontWeight: "700",
//     color: "#115E59",
//   },

//   modeInformationText: {
//     fontSize: 11,
//     color: "#0F766E",
//     marginTop: 2,
//     lineHeight: 16,
//   },

//   // SEARCH
//   searchSection: {
//     paddingHorizontal: 16,
//     paddingTop: 12,
//     paddingBottom: 8,
//   },

//   searchInputContainer: {
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: "#FFFFFF",
//     borderRadius: 12,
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

//   // SORT
//   sortSection: {
//     paddingHorizontal: 16,
//     paddingBottom: 12,
//     paddingTop: 4,
//     backgroundColor: "#F8FAFC",
//   },

//   sortLabel: {
//     fontSize: 13,
//     fontWeight: "700",
//     color: "#334155",
//     marginBottom: 8,
//   },

//   sortButtonsRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//   },

//   sortButton: {
//     flex: 1,
//     height: 38,
//     borderRadius: 20,
//     borderWidth: 1,
//     borderColor: "#CBD5E1",
//     backgroundColor: "#F1F5F9",
//     alignItems: "center",
//     justifyContent: "center",
//     marginHorizontal: 3,
//   },

//   sortButtonActive: {
//     backgroundColor: PRIMARY_COLOR,
//     borderColor: PRIMARY_COLOR,
//   },

//   sortButtonText: {
//     fontSize: 12,
//     fontWeight: "600",
//     color: "#475569",
//   },

//   sortButtonTextActive: {
//     color: "#FFFFFF",
//     fontWeight: "700",
//   },

//   // SELECTION BAR
//   selectionBar: {
//     marginHorizontal: 16,
//     marginBottom: 10,
//     paddingHorizontal: 10,
//     paddingVertical: 10,
//     borderRadius: 12,
//     backgroundColor: "#FFFFFF",
//     borderWidth: 1,
//     borderColor: "#D1FAE5",
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//   },

//   selectionInfo: {
//     flex: 1,
//     flexDirection: "row",
//     alignItems: "center",
//   },

//   selectionCountCircle: {
//     width: 34,
//     height: 34,
//     borderRadius: 17,
//     backgroundColor: PRIMARY_COLOR,
//     alignItems: "center",
//     justifyContent: "center",
//   },

//   selectionCountText: {
//     color: "#FFFFFF",
//     fontSize: 14,
//     fontWeight: "700",
//   },

//   selectionTextContainer: {
//     flex: 1,
//     marginLeft: 9,
//   },

//   selectionTitle: {
//     fontSize: 13,
//     fontWeight: "700",
//     color: "#0F172A",
//   },

//   selectionSubtitle: {
//     fontSize: 11,
//     color: "#64748B",
//     marginTop: 2,
//   },

//   selectionActions: {
//     flexDirection: "row",
//     alignItems: "center",
//     marginLeft: 8,
//   },

//   clearButton: {
//     width: 36,
//     height: 36,
//     borderRadius: 18,
//     alignItems: "center",
//     justifyContent: "center",
//     backgroundColor: "#F1F5F9",
//     marginRight: 6,
//   },

//   continueButton: {
//     height: 36,
//     paddingHorizontal: 12,
//     borderRadius: 9,
//     backgroundColor: PRIMARY_COLOR,
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//   },

//   continueButtonText: {
//     color: "#FFFFFF",
//     fontSize: 12,
//     fontWeight: "700",
//     marginRight: 5,
//   },

//   // LOADING
//   centerContainer: {
//     flex: 1,
//     justifyContent: "center",
//     alignItems: "center",
//     padding: 24,
//   },

//   loadingText: {
//     marginTop: 12,
//     color: "#64748B",
//     fontSize: 14,
//     fontWeight: "500",
//   },

//   // LIST
//   listContent: {
//     paddingHorizontal: 16,
//     paddingBottom: 40,
//   },

//   listContentWithSelection: {
//     paddingBottom: 60,
//   },

//   // CARD
//   card: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 16,
//     padding: 16,
//     marginBottom: 16,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     shadowColor: "#0F172A",
//     shadowOffset: { width: 0, height: 2 },
//     shadowOpacity: 0.04,
//     shadowRadius: 8,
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

//   recommendationTextContainer: { flex: 1, marginLeft: 8 },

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

//   avatarContainer: {
//     width: 44,
//     height: 44,
//     borderRadius: 22,
//     backgroundColor: "#EFF6FF",
//     borderWidth: 1,
//     borderColor: "#DBEAFE",
//     alignItems: "center",
//     justifyContent: "center",
//   },

//   avatarText: {
//     fontSize: 18,
//     fontWeight: "700",
//     color: PRIMARY_COLOR,
//   },

//   headerInfo: {
//     flex: 1,
//     marginLeft: 12,
//     marginRight: 8,
//   },

//   tutorName: {
//     fontSize: 16,
//     fontWeight: "700",
//     color: "#0F172A",
//   },

//   ratingRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     marginTop: 2,
//   },

//   ratingVal: {
//     fontSize: 13,
//     fontWeight: "700",
//     color: "#0F172A",
//     marginLeft: 4,
//   },

//   reviewCount: {
//     fontSize: 13,
//     color: "#64748B",
//     marginLeft: 4,
//   },

//   // CHECKBOX
//   checkbox: {
//     width: 26,
//     height: 26,
//     borderRadius: 13,
//     borderWidth: 2,
//     borderColor: "#CBD5E1",
//     alignItems: "center",
//     justifyContent: "center",
//   },

//   checkboxSelected: {
//     backgroundColor: PRIMARY_COLOR,
//     borderColor: PRIMARY_COLOR,
//   },

//   // TUTOR INFO
//   tutorInfoRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     marginTop: 12,
//     paddingTop: 10,
//     borderTopWidth: 1,
//     borderTopColor: "#F1F5F9",
//   },

//   infoItem: {
//     flexDirection: "row",
//     alignItems: "center",
//     flex: 1,
//     marginRight: 8,
//   },

//   infoText: {
//     flex: 1,
//     fontSize: 12,
//     color: "#475569",
//     marginLeft: 5,
//   },

//   // LAB / LANGUAGES / PREVIOUS TEACHERS
//   labRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     marginTop: 10,
//   },

//   labText: {
//     fontSize: 12,
//     fontWeight: "600",
//     marginLeft: 6,
//   },

//   chipsSection: {
//     marginTop: 10,
//   },

//   chipsLabel: {
//     fontSize: 11,
//     fontWeight: "700",
//     color: "#64748B",
//     textTransform: "uppercase",
//     marginBottom: 5,
//   },

//   chipsWrap: {
//     flexDirection: "row",
//     flexWrap: "wrap",
//   },

//   languageChip: {
//     backgroundColor: "#EFF6FF",
//     borderWidth: 1,
//     borderColor: "#DBEAFE",
//     borderRadius: 8,
//     paddingHorizontal: 8,
//     paddingVertical: 4,
//     marginRight: 6,
//     marginBottom: 6,
//   },

//   languageChipText: {
//     fontSize: 11,
//     fontWeight: "600",
//     color: "#1D4ED8",
//   },

//   previousTeacherRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     marginTop: 3,
//   },

//   previousTeacherText: {
//     flex: 1,
//     fontSize: 12,
//     color: "#475569",
//     marginLeft: 5,
//   },

//   moreText: {
//     fontSize: 11,
//     color: "#94A3B8",
//     marginTop: 3,
//   },

//   // FEE
//   feeRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     marginTop: 10,
//   },

//   feeText: {
//     fontSize: 13,
//     fontWeight: "700",
//     color: PRIMARY_COLOR,
//     marginLeft: 6,
//   },

//   // LOCATION
//   locationContainer: {
//     marginTop: 9,
//     paddingTop: 9,
//     borderTopWidth: 1,
//     borderTopColor: "#F1F5F9",
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//   },

//   metaRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     flex: 1,
//     marginRight: 8,
//   },

//   metaText: {
//     flex: 1,
//     fontSize: 12,
//     color: "#475569",
//     marginLeft: 6,
//   },

//   modeBadge: {
//     flexDirection: "row",
//     alignItems: "center",
//     paddingHorizontal: 8,
//     paddingVertical: 5,
//     borderRadius: 8,
//     backgroundColor: "#F0FDFA",
//     borderWidth: 1,
//     borderColor: "#CCFBF1",
//   },

//   modeBadgeText: {
//     fontSize: 10,
//     fontWeight: "700",
//     color: "#0F766E",
//     marginLeft: 4,
//   },

//   // LT ROOM
//   ltRoomCard: {
//     marginTop: 12,
//     padding: 12,
//     borderRadius: 12,
//     backgroundColor: "#F8FAFC",
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//   },

//   ltRoomHeader: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//   },

//   ltRoomTitleRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     flex: 1,
//   },

//   ltRoomTitle: {
//     fontSize: 13,
//     fontWeight: "700",
//     color: "#0F172A",
//     marginLeft: 7,
//   },

//   ltAvailableBadge: {
//     flexDirection: "row",
//     alignItems: "center",
//     paddingHorizontal: 7,
//     paddingVertical: 4,
//     borderRadius: 7,
//     backgroundColor: "#DCFCE7",
//   },

//   ltAvailableDot: {
//     width: 6,
//     height: 6,
//     borderRadius: 3,
//     backgroundColor: "#16A34A",
//     marginRight: 5,
//   },

//   ltAvailableText: {
//     fontSize: 10,
//     fontWeight: "700",
//     color: "#15803D",
//   },

//   ltRoomStats: {
//     flexDirection: "row",
//     flexWrap: "wrap",
//     marginTop: 9,
//   },

//   ltRoomStat: {
//     flexDirection: "row",
//     alignItems: "center",
//     marginRight: 12,
//     marginTop: 4,
//   },

//   ltRoomStatText: {
//     fontSize: 11,
//     color: "#64748B",
//     marginLeft: 4,
//   },

//   ltRoomRemainingText: {
//     fontSize: 11,
//     fontWeight: "700",
//     color: PRIMARY_COLOR,
//     marginLeft: 4,
//   },

//   // SLOT
//   slotCardAvailable: {
//     borderRadius: 12,
//     padding: 12,
//     marginTop: 12,
//     backgroundColor: "#F0FDF4",
//     borderWidth: 1,
//     borderColor: "#DCFCE7",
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

//   planBannerTextContainer: {
//     flex: 1,
//     marginLeft: 8,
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

//   slotHeaderRow: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//     alignItems: "center",
//   },

//   statusBadge: {
//     flexDirection: "row",
//     alignItems: "center",
//     paddingHorizontal: 8,
//     paddingVertical: 4,
//     borderRadius: 6,
//     backgroundColor: "#DCFCE7",
//   },

//   statusDot: {
//     width: 6,
//     height: 6,
//     borderRadius: 3,
//     marginRight: 6,
//     backgroundColor: "#16A34A",
//   },

//   statusText: {
//     fontSize: 12,
//     fontWeight: "600",
//     color: "#15803D",
//   },

//   slotDetailGrid: {
//     flexDirection: "row",
//     alignItems: "center",
//     marginTop: 8,
//   },

//   slotDetailItem: {
//     flexDirection: "row",
//     alignItems: "center",
//     marginRight: 16,
//   },

//   slotDetailText: {
//     fontSize: 13,
//     fontWeight: "600",
//     color: "#334155",
//     marginLeft: 6,
//   },

//   availabilityMessage: {
//     fontSize: 11,
//     color: "#15803D",
//     marginTop: 8,
//     lineHeight: 16,
//   },

//   // REQUEST BUTTON
//   requestButton: {
//     backgroundColor: PRIMARY_COLOR,
//     borderRadius: 10,
//     height: 44,
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//     marginTop: 14,
//   },

//   requestButtonSelected: {
//     backgroundColor: "#15803D",
//   },

//   requestButtonText: {
//     color: "#FFFFFF",
//     fontSize: 14,
//     fontWeight: "600",
//     marginLeft: 6,
//   },

//   // EMPTY
//   emptyContainer: {
//     alignItems: "center",
//     justifyContent: "center",
//     paddingVertical: 48,
//     paddingHorizontal: 24,
//   },

//   emptyIconCircle: {
//     width: 64,
//     height: 64,
//     borderRadius: 32,
//     backgroundColor: "#F1F5F9",
//     alignItems: "center",
//     justifyContent: "center",
//     marginBottom: 12,
//   },

//   emptyTitle: {
//     fontSize: 16,
//     fontWeight: "700",
//     color: "#0F172A",
//   },

//   emptySubtext: {
//     fontSize: 13,
//     color: "#64748B",
//     textAlign: "center",
//     marginTop: 4,
//     lineHeight: 18,
//   },

//   // MODAL
//   modalOverlay: {
//     flex: 1,
//     backgroundColor: "rgba(15, 23, 42, 0.5)",
//     justifyContent: "center",
//     padding: 20,
//   },

//   modalCard: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 20,
//     maxHeight: "88%",
//     shadowColor: "#000",
//     shadowOffset: { width: 0, height: 10 },
//     shadowOpacity: 0.15,
//     shadowRadius: 20,
//     elevation: 10,
//     overflow: "hidden",
//   },

//   modalHeader: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//     alignItems: "center",
//     paddingHorizontal: 20,
//     paddingVertical: 16,
//     borderBottomWidth: 1,
//     borderBottomColor: "#F1F5F9",
//   },

//   modalHeaderTextContainer: {
//     flex: 1,
//   },

//   modalHeaderTitle: {
//     fontSize: 18,
//     fontWeight: "700",
//     color: "#0F172A",
//   },

//   modalHeaderSubtitle: {
//     fontSize: 12,
//     color: "#64748B",
//     marginTop: 2,
//   },

//   modalCloseButton: {
//     padding: 4,
//   },

//   modalBody: {
//     padding: 20,
//   },

//   // SELECTED TUTORS
//   selectedTutorsContainer: {
//     marginBottom: 16,
//   },

//   selectedTutorRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: "#F8FAFC",
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     borderRadius: 10,
//     padding: 9,
//     marginBottom: 7,
//   },

//   selectedTutorAvatar: {
//     width: 34,
//     height: 34,
//     borderRadius: 17,
//     backgroundColor: "#EFF6FF",
//     alignItems: "center",
//     justifyContent: "center",
//   },

//   selectedTutorAvatarText: {
//     fontSize: 14,
//     fontWeight: "700",
//     color: PRIMARY_COLOR,
//   },

//   selectedTutorInfo: {
//     flex: 1,
//     marginLeft: 9,
//   },

//   selectedTutorName: {
//     fontSize: 13,
//     fontWeight: "700",
//     color: "#0F172A",
//   },

//   selectedTutorDetails: {
//     fontSize: 11,
//     color: "#64748B",
//     marginTop: 2,
//   },

//   selectedTutorRoom: {
//     fontSize: 10,
//     fontWeight: "600",
//     color: PRIMARY_COLOR,
//     marginTop: 2,
//   },

//   removeTutorButton: {
//     width: 32,
//     height: 32,
//     borderRadius: 16,
//     backgroundColor: "#E2E8F0",
//     alignItems: "center",
//     justifyContent: "center",
//   },

//   // SUMMARY
//   summaryCard: {
//     backgroundColor: "#F8FAFC",
//     borderRadius: 12,
//     padding: 12,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     marginBottom: 16,
//   },

//   summaryTitle: {
//     fontSize: 12,
//     fontWeight: "700",
//     color: "#64748B",
//     textTransform: "uppercase",
//     marginBottom: 8,
//   },

//   summaryRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     marginBottom: 4,
//   },

//   summaryText: {
//     fontSize: 13,
//     fontWeight: "600",
//     color: "#0F172A",
//     marginLeft: 8,
//   },

//   summaryModeRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     marginTop: 6,
//     paddingTop: 7,
//     borderTopWidth: 1,
//     borderTopColor: "#E2E8F0",
//   },

//   summaryModeText: {
//     flex: 1,
//     fontSize: 12,
//     fontWeight: "600",
//     color: "#0F766E",
//     marginLeft: 8,
//   },

//   // INFO NOTICE
//   infoNotice: {
//     flexDirection: "row",
//     alignItems: "flex-start",
//     backgroundColor: "#F0FDFA",
//     borderWidth: 1,
//     borderColor: "#CCFBF1",
//     borderRadius: 10,
//     padding: 11,
//     marginBottom: 16,
//   },

//   infoNoticeText: {
//     flex: 1,
//     fontSize: 12,
//     lineHeight: 17,
//     color: "#115E59",
//     marginLeft: 8,
//   },

//   // FORM
//   fieldLabel: {
//     fontSize: 13,
//     fontWeight: "600",
//     color: "#334155",
//     marginBottom: 8,
//   },

//   segmentedControl: {
//     flexDirection: "row",
//     backgroundColor: "#F1F5F9",
//     borderRadius: 10,
//     padding: 3,
//     marginBottom: 16,
//   },

//   segmentButton: {
//     flex: 1,
//     paddingVertical: 10,
//     alignItems: "center",
//     borderRadius: 8,
//   },

//   segmentButtonActive: {
//     backgroundColor: "#FFFFFF",
//     shadowColor: "#000",
//     shadowOffset: { width: 0, height: 1 },
//     shadowOpacity: 0.08,
//     shadowRadius: 2,
//     elevation: 1,
//   },

//   segmentText: {
//     fontSize: 13,
//     fontWeight: "600",
//     color: "#64748B",
//   },

//   segmentTextActive: {
//     color: PRIMARY_COLOR,
//   },

//   // DURATION
//   durationSection: {
//     marginBottom: 16,
//   },

//   textInputWrapper: {
//     flexDirection: "row",
//     alignItems: "center",
//     borderWidth: 1,
//     borderColor: "#CBD5E1",
//     borderRadius: 10,
//     paddingHorizontal: 12,
//     height: 44,
//   },

//   modalTextInput: {
//     flex: 1,
//     fontSize: 14,
//     color: "#0F172A",
//   },

//   unitChipContainer: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//   },

//   unitChip: {
//     flex: 1,
//     paddingVertical: 10,
//     alignItems: "center",
//     borderRadius: 8,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     backgroundColor: "#F8FAFC",
//     marginHorizontal: 3,
//   },

//   unitChipSelected: {
//     borderColor: PRIMARY_COLOR,
//     backgroundColor: "#EFF6FF",
//   },

//   unitChipText: {
//     fontSize: 12,
//     fontWeight: "600",
//     color: "#64748B",
//   },

//   unitChipTextSelected: {
//     color: PRIMARY_COLOR,
//   },

//   // MODAL ACTIONS
//   modalActions: {
//     marginTop: 8,
//   },

//   submitButton: {
//     backgroundColor: PRIMARY_COLOR,
//     borderRadius: 10,
//     minHeight: 46,
//     paddingHorizontal: 12,
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//   },

//   submitButtonText: {
//     color: "#FFFFFF",
//     fontSize: 14,
//     fontWeight: "600",
//   },

//   disabledButton: {
//     opacity: 0.6,
//   },

//   cancelButton: {
//     height: 40,
//     alignItems: "center",
//     justifyContent: "center",
//     marginTop: 6,
//   },

//   cancelButtonText: {
//     color: "#64748B",
//     fontSize: 14,
//     fontWeight: "600",
//   },
// });

// export default StudentFindTutorNonVisiting;


































































































// // import React, { useEffect, useRef, useState } from "react";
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

// // const PRIMARY_COLOR = colors?.primary || "#249688";

// // const DURATION_UNITS = ["Days", "Weeks", "Months"];

// // // Backend accepts: institute | feedback | grade | fee
// // const SORT_OPTIONS = [
// //   { key: "institute", label: "Institute" },
// //   { key: "feedback", label: "Feedback" },
// //   { key: "grade", label: "Grade" },
// //   { key: "fee", label: "Payment" },
// // ];

// // const DEFAULT_EMPTY_MESSAGE =
// //   "No approved Non-Visiting tutors have an available common slot and LT room for this course.";

// // // ======================================================
// // // HELPERS
// // // ======================================================

// // const toNumber = (value, fallback = 0) => {
// //   const n = Number(value);
// //   return Number.isFinite(n) ? n : fallback;
// // };

// // const parseBoolean = (value) => {
// //   if (value === true || value === 1) return true;
// //   if (value === false || value === 0) return false;
// //   if (typeof value === "string") {
// //     const v = value.trim().toLowerCase();
// //     if (v === "true" || v === "1" || v === "yes") return true;
// //     if (v === "false" || v === "0" || v === "no") return false;
// //   }
// //   return null; // unknown / not provided
// // };

// // const StudentFindTutorNonVisiting = ({ navigation, route }) => {
// //   const { courseId, courseName, planType, planWeeks, planClassesPerWeek } = route.params || {};

// //   // ======================================================
// //   // STATE
// //   // ======================================================

// //   const [tutorsData, setTutorsData] = useState([]);
// //   const [loading, setLoading] = useState(true);
// //   const [search, setSearch] = useState("");
// //   const [sortBy, setSortBy] = useState("feedback");
// //   const [emptyMessage, setEmptyMessage] = useState("");

// //   const [selectedTutors, setSelectedTutors] = useState([]);
// //   const [selectedRequestDay, setSelectedRequestDay] = useState("");
// //   const [selectedRequestTime, setSelectedRequestTime] = useState("");

// //   const [requestModal, setRequestModal] = useState(false);
// //   const [learningMode, setLearningMode] = useState("FullTime");
// //   const [learningDuration, setLearningDuration] = useState("");
// //   const [learningDurationUnit, setLearningDurationUnit] = useState("Weeks");

// //   // Number of weekly slots each tutor must be selected
// //   // for (1 / 2 / 4 according to the enrolled course
// //   // plan). Initialized from the previous screen and
// //   // refreshed from the search API response.
// //   const [requiredSlots, setRequiredSlots] = useState(
// //     Number(planClassesPerWeek) > 0 ? Number(planClassesPerWeek) : 1
// //   );

// //   const [planTypeState, setPlanTypeState] = useState(planType || "Normal");

// //   // =====================================
// //   // ACCELERATED COURSE PLAN
// //   // =====================================
// //   const [requestLoading, setRequestLoading] = useState(false);

// //   // Prevents an older response from overwriting a newer one
// //   const fetchIdRef = useRef(0);

// //   // ======================================================
// //   // FETCH TUTORS
// //   // ======================================================

// //   useEffect(() => {
// //     fetchTutors(sortBy);
// //     // eslint-disable-next-line react-hooks/exhaustive-deps
// //   }, [sortBy]);

// //   const fetchTutors = async (selectedSort = "feedback") => {
// //     const myFetchId = ++fetchIdRef.current;
// //     const isLatest = () => myFetchId === fetchIdRef.current;

// //     try {
// //       setLoading(true);

// //       if (!courseId) {
// //         Alert.alert("Error", "Course information is missing.");
// //         navigation.goBack();
// //         return;
// //       }

// //       const token = await AsyncStorage.getItem("token");

// //       if (!token) {
// //         Alert.alert(
// //           "Authentication Error",
// //           "Your login session has expired. Please login again."
// //         );
// //         setTutorsData([]);
// //         return;
// //       }

// //       // Backend only needs courseId + sortBy
// //       const url =
// //         `${BASE_URL}/Student/search-non-visiting-tutors` +
// //         `?courseId=${encodeURIComponent(courseId)}` +
// //         `&sortBy=${encodeURIComponent(selectedSort)}`;

// //       console.log("SEARCH NON-VISITING TUTORS:", url);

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
// //       } catch (error) {
// //         console.log("JSON PARSE ERROR:", error);
// //         data = { message: responseText || "Invalid server response." };
// //       }

// //       console.log("NON-VISITING SEARCH STATUS:", response.status);

// //       // Ignore outdated responses
// //       if (!isLatest()) {
// //         return;
// //       }

// //       // ---------------- SUCCESS ----------------
// //       if (response.ok) {
// //         setTutorsData(Array.isArray(data?.tutors) ? data.tutors : []);

// //         // Plan requirement returned by the backend
// //         // (authoritative source of truth).

// //         if (Number(data?.required_slots_per_week) > 0) {
// //           setRequiredSlots(Number(data.required_slots_per_week));
// //         }

// //         if (data?.plan_type) {
// //           setPlanTypeState(data.plan_type);
// //         }

// //         setEmptyMessage("");
// //         return;
// //       }

// //       // ---------------- ERRORS ----------------
// //       setTutorsData([]);

// //       // 401: student / token problem
// //       if (response.status === 401) {
// //         setEmptyMessage("");
// //         Alert.alert(
// //           "Authentication Error",
// //           data?.message || "Your login session has expired. Please login again."
// //         );
// //         return;
// //       }

// //       // 404: course not found, student has no schedules,
// //       // or no tutor / LT room available. Show inside the empty state.
// //       if (response.status === 404) {
// //         setEmptyMessage(data?.message || DEFAULT_EMPTY_MESSAGE);
// //         return;
// //       }

// //       // Anything else (500 etc.)
// //       setEmptyMessage(
// //         data?.message || "Unable to load available tutors right now."
// //       );

// //       Alert.alert("Error", data?.message || "Unable to load available tutors.");
// //     } catch (error) {
// //       console.log("FETCH NON-VISITING TUTORS ERROR:", error);

// //       if (isLatest()) {
// //         setTutorsData([]);
// //         setEmptyMessage("Unable to connect to the server.");
// //         Alert.alert("Error", "Unable to load available tutors.");
// //       }
// //     } finally {
// //       if (isLatest()) {
// //         setLoading(false);
// //       }
// //     }
// //   };

// //   // ======================================================
// //   // SMALL GETTERS
// //   // ======================================================

// //   const getInstitute = (item) => item?.institute || "Institute unavailable";
// //   const getGrade = (item) => item?.grade || "N/A";
// //   const getHourlyRate = (item) => toNumber(item?.hourly_rate, 0);
// //   const getRating = (item) => toNumber(item?.average_rating, 0);
// //   const getReviewCount = (item) => toNumber(item?.total_reviews, 0);
// //   const getRoomCapacity = (item) => toNumber(item?.lt_room_capacity, 0);
// //   const getBookedCount = (item) => toNumber(item?.lt_booked_count, 0);
// //   const getRemainingCapacity = (item) =>
// //     toNumber(item?.lt_remaining_capacity, 0);

// //   // ======================================================
// //   // SELECTION HELPERS
// //   // ======================================================

// //   // Tutor selected at all (any slot)
// //   const isTutorSelected = (tutorId) =>
// //     selectedTutors.some((t) => Number(t?.tutor_id) === Number(tutorId));

// //   // All slots currently selected for one tutor
// //   const getTutorSelectedSlots = (tutorId) => {
// //     const tutor = selectedTutors.find(
// //       (t) => Number(t?.tutor_id) === Number(tutorId)
// //     );

// //     return tutor?.slots || [];
// //   };

// //   // Exact tutor + day + time selected (used for card highlight)
// //   const isSlotSelected = (item) =>
// //     selectedTutors.some(
// //       (t) =>
// //         Number(t?.tutor_id) === Number(item?.tutor_id) &&
// //         String(t?.day || "").trim() === String(item?.day || "").trim() &&
// //         String(t?.time || "").trim() === String(item?.time || "").trim()
// //     );

// //   const clearSelectedTutors = () => {
// //     if (requestLoading) return;
// //     setSelectedTutors([]);
// //     setSelectedRequestDay("");
// //     setSelectedRequestTime("");
// //   };

// //   // Removes a tutor and ALL their selected slots
// //   // (used by the request modal's remove button).
// //   const removeTutorCompletely = (tutorId) => {
// //     if (requestLoading) return;

// //     const remaining = selectedTutors.filter(
// //       (t) => Number(t?.tutor_id) !== Number(tutorId)
// //     );

// //     setSelectedTutors(remaining);

// //     const firstRemaining = remaining[0]?.slots?.[0];

// //     setSelectedRequestDay(firstRemaining?.day || "");
// //     setSelectedRequestTime(firstRemaining?.time || "");
// //   };

// //   const toggleTutorSelection = (item) => {
// //     const tutorId = Number(item?.tutor_id);

// //     if (!tutorId) {
// //       Alert.alert("Error", "Invalid tutor selected.");
// //       return;
// //     }

// //     // ---------------- VALIDATE SLOT ----------------
// //     if (item?.is_available !== true) {
// //       Alert.alert(
// //         "Tutor Unavailable",
// //         item?.availability_message || "This tutor slot is not available."
// //       );
// //       return;
// //     }

// //     const itemDay = String(item?.day || "").trim();
// //     const itemTime = String(item?.time || "").trim();

// //     if (!itemDay || !itemTime) {
// //       Alert.alert(
// //         "Invalid Slot",
// //         "This tutor does not have a valid available day and time."
// //       );
// //       return;
// //     }

// //     const alreadySelected = isTutorSelected(tutorId);

// //     // ---------------- REMOVE ONE SLOT ----------------
// //     if (alreadySelected && isSlotSelected(item)) {
// //       const remaining = selectedTutors
// //         .map((t) =>
// //           Number(t?.tutor_id) === tutorId
// //             ? {
// //                 ...t,
// //                 slots: (t.slots || []).filter(
// //                   (slot) =>
// //                     String(slot.day || "").trim() !== itemDay ||
// //                     String(slot.time || "").trim() !== itemTime
// //                 ),
// //               }
// //             : t
// //         )
// //         .filter((t) => (t.slots || []).length > 0);

// //       setSelectedTutors(remaining);

// //       const firstRemaining = remaining[0]?.slots?.[0];

// //       setSelectedRequestDay(firstRemaining?.day || "");
// //       setSelectedRequestTime(firstRemaining?.time || "");

// //       if (remaining.length === 0) {
// //         setRequestModal(false);
// //       }

// //       return;
// //     }

// //     // ---------------- ADD ANOTHER SLOT (PLAN LIMIT) ----------------
// //     if (alreadySelected) {
// //       const currentSlots = getTutorSelectedSlots(tutorId);

// //       if (currentSlots.length >= requiredSlots) {
// //         Alert.alert(
// //           "Plan Limit Reached",
// //           `Your plan allows exactly ${requiredSlots} slot(s) per week for this tutor. Remove a selected slot first to choose a different one.`
// //         );
// //         return;
// //       }

// //       setSelectedTutors((previous) =>
// //         previous.map((t) =>
// //           Number(t?.tutor_id) === tutorId
// //             ? {
// //                 ...t,
// //                 slots: [
// //                   ...(t.slots || []),
// //                   { day: itemDay, time: itemTime },
// //                 ],
// //               }
// //             : t
// //         )
// //       );

// //       return;
// //     }

// //     // ---------------- ADD ----------------
// //     const tutorObject = {
// //       tutor_id: tutorId,
// //       tutor_name: item?.tutor_name || "Tutor",
// //       location: item?.location || "",
// //       qualification: item?.qualification || "",
// //       experience: item?.experience ?? "",
// //       teaching_mode: item?.teaching_mode || "Non-Visiting",
// //       course_id: item?.course_id ?? Number(courseId),
// //       institute: item?.institute || "",
// //       grade: item?.grade || "",
// //       lab_completed: item?.lab_completed ?? null,
// //       previous_teachers: Array.isArray(item?.previous_teachers)
// //         ? item.previous_teachers
// //         : [],
// //       programming_languages: Array.isArray(item?.programming_languages)
// //         ? item.programming_languages
// //         : [],
// //       hourly_rate: item?.hourly_rate ?? 0,
// //       average_rating: item?.average_rating ?? 0,
// //       total_reviews: item?.total_reviews ?? 0,
// //       lt_room_id: item?.lt_room_id ?? null,
// //       lt_room_name: item?.lt_room_name || "",
// //       lt_room_capacity: item?.lt_room_capacity ?? 0,
// //       lt_booked_count: item?.lt_booked_count ?? 0,
// //       lt_remaining_capacity: item?.lt_remaining_capacity ?? 0,

// //       // ALL weekly slots selected for this tutor.
// //       // More slots are added by tapping other slot cards.
// //       slots: [{ day: itemDay, time: itemTime }],

// //       day: itemDay,
// //       time: itemTime,
// //       is_available: true,
// //       availability_message: item?.availability_message || "Available",
// //     };

// //     setSelectedTutors((previous) => [...previous, tutorObject]);
// //     setSelectedRequestDay(itemDay);
// //     setSelectedRequestTime(itemTime);
// //   };

// //   // ======================================================
// //   // MODAL HELPERS
// //   // ======================================================


// //   const resetLearningFields = () => {
// //     setLearningMode("FullTime");
// //     setLearningDuration("");
// //     setLearningDurationUnit("Weeks");

// //   };

// //   const openRequestModal = () => {
// //     if (selectedTutors.length === 0) {
// //       Alert.alert("Select Tutor", "Please select at least one tutor.");
// //       return;
// //     }

// //     const invalidTutor = selectedTutors.find(
// //       (tutor) =>
// //         !tutor?.tutor_id ||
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
// //         "Missing Slots",
// //         `Your plan requires exactly ${requiredSlots} slot(s) per week for ${invalidTutor?.tutor_name || "each tutor"}. Currently selected: ${(invalidTutor?.slots || []).length}.`
// //       );
// //       return;
// //     }

// //     resetLearningFields();
// //     setRequestModal(true);
// //   };

// //   const closeRequestModal = () => {
// //     if (requestLoading) return;

// //     setRequestModal(false);
// //     resetLearningFields();
// //   };

// //   // ======================================================
// //   // SEND REQUEST
// //   // ======================================================

  
// // const sendRequest = async () => {
// //   if (requestLoading) return;

// //   try {
// //     // =====================================
// //     // STEP 1: BASIC VALIDATION
// //     // =====================================

// //     if (!selectedTutors.length) {
// //       Alert.alert("Validation Error", "Please select at least one tutor.");
// //       return;
// //     }

// //     if (!courseId) {
// //       Alert.alert("Validation Error", "Course is not selected.");
// //       return;
// //     }

// //     if (!selectedRequestDay || !selectedRequestTime) {
// //       Alert.alert("Validation Error", "Please select a valid day and time.");
// //       return;
// //     }

// //     // Each tutor must carry exactly the number of
// //     // weekly slots required by the enrolled plan.

// //     const invalidSlotTutor = selectedTutors.find(
// //       (tutor) =>
// //         !Array.isArray(tutor.slots) ||
// //         tutor.slots.length !== requiredSlots ||
// //         tutor.slots.some(
// //           (slot) =>
// //             !String(slot?.day || "").trim() ||
// //             !String(slot?.time || "").trim()
// //         )
// //     );

// //     if (invalidSlotTutor) {
// //       Alert.alert(
// //         "Validation Error",
// //         `Exactly ${requiredSlots} slot(s) per week are required for ${invalidSlotTutor?.tutor_name || "a selected tutor"}.`
// //       );
// //       return;
// //     }

// //     if (!learningMode) {
// //       Alert.alert("Validation Error", "Learning mode is required.");
// //       return;
// //     }

// //     // =====================================
// //     // STEP 2: LEARNING MODE VALIDATION
// //     // =====================================

// //     let durationValue = null;
// //     let durationUnitValue = null;

// //     if (learningMode === "SpecificTime") {
// //       const duration = Number(learningDuration);

// //       if (
// //         !String(learningDuration).trim() ||
// //         !Number.isFinite(duration) ||
// //         duration <= 0
// //       ) {
// //         Alert.alert(
// //           "Validation Error",
// //           "Please enter a valid learning duration."
// //         );
// //         return;
// //       }

// //       if (!DURATION_UNITS.includes(learningDurationUnit)) {
// //         Alert.alert("Validation Error", "Please select a valid duration unit.");
// //         return;
// //       }

// //       durationValue = duration;
// //       durationUnitValue = learningDurationUnit;
// //     }

// //     // =====================================
// //     // STEP 3: VALIDATE TUTOR IDS
// //     // =====================================

// //     const tutorIds = [
// //       ...new Set(
// //         selectedTutors
// //           .map((tutor) => Number(tutor.tutor_id))
// //           .filter((id) => Number.isInteger(id) && id > 0)
// //       ),
// //     ];

// //     if (!tutorIds.length) {
// //       Alert.alert("Validation Error", "No valid tutor was selected.");
// //       return;
// //     }

// //     // The backend uses the plan saved at course enrollment.

// //     // =====================================
// //     // STEP 5: CREATE BACKEND REQUEST BODY
// //     // =====================================

// //     const requestBody = {
// //       course_id: Number(courseId),
// //       tutor_requests: selectedTutors.map((tutor) => ({
// //         tutor_id: Number(tutor.tutor_id),

// //         // Primary slot = first selected slot
// //         day: String(tutor.slots[0].day).trim(),
// //         time: String(tutor.slots[0].time).trim(),

// //         // ALL weekly slots selected for this tutor
// //         slots: (tutor.slots || []).map((slot) => ({
// //           day: String(slot.day).trim(),
// //           time: String(slot.time).trim(),
// //         })),
// //       })),

// //       learning_mode: learningMode,

// //       learning_duration: durationValue,

// //       learning_duration_unit: durationUnitValue,

// //     };

// //     console.log(
// //       "CREATE TUTOR REQUEST BODY:",
// //       JSON.stringify(requestBody, null, 2)
// //     );

// //     // =====================================
// //     // STEP 6: AUTHENTICATION
// //     // =====================================

// //     const token = await AsyncStorage.getItem("token");

// //     if (!token) {
// //       Alert.alert(
// //         "Authentication Error",
// //         "Your login session has expired. Please login again."
// //       );
// //       return;
// //     }

// //     // =====================================
// //     // STEP 7: SEND REQUEST
// //     // =====================================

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
// //       data = responseText ? JSON.parse(responseText) : {};
// //     } catch (error) {
// //       data = {
// //         message: responseText || "Invalid server response.",
// //       };
// //     }

// //     console.log("CREATE REQUEST STATUS:", response.status);
// //     console.log("CREATE REQUEST RESPONSE:", data);

// //     // =====================================
// //     // STEP 8: SUCCESS RESPONSE
// //     // =====================================

// //     if (response.ok && data?.success !== false) {
// //       const totalTutors = data?.total_tutors ?? tutorIds.length;

// //       setRequestModal(false);

// //       setSelectedTutors([]);
// //       setSelectedRequestDay("");
// //       setSelectedRequestTime("");

// //       resetLearningFields();

// //       let successMessage =
// //         data?.message || "Tutor request created successfully.";

// //       successMessage += `\n\nRequest Group ID: ${
// //         data?.request_group_id ?? "N/A"
// //       }`;

// //       successMessage += `\nRequest ID: ${
// //         data?.request_id ?? "N/A"
// //       }`;

// //       successMessage += `\n\nTotal Tutors: ${totalTutors}`;

// //       successMessage += `\n\nCourse Plan: ${
// //         data?.plan_type || planType
// //       }`;

// //       successMessage += `\nOriginal Duration: ${
// //         data?.original_duration_weeks ?? "N/A"
// //       } weeks`;

// //       successMessage += `\nOriginal Classes Per Week: ${
// //         data?.original_classes_per_week ?? "N/A"
// //       }`;

// //       successMessage += `\nRequested Duration: ${
// //         data?.requested_duration_weeks ?? "N/A"
// //       } weeks`;

// //       successMessage += `\nRequested Classes Per Week: ${
// //         data?.requested_classes_per_week ?? "N/A"
// //       }`;

// //       successMessage += `\nTotal Classes: ${
// //         data?.total_classes ?? "N/A"
// //       }`;

// //       successMessage += `\n\nStart Date: ${
// //         data?.start_date ?? "N/A"
// //       }`;

// //       if (data?.current_tutor_id) {
// //         successMessage += `\n\nFirst Tutor ID: ${data.current_tutor_id}`;
// //       }

// //       if (data?.response_deadline) {
// //         successMessage += "\nFirst tutor has 2 minutes to accept.";
// //       }

// //       Alert.alert(
// //         "Request Sent Successfully",
// //         successMessage,
// //         [
// //           {
// //             text: "OK",
// //             onPress: () => {
// //               fetchTutors(sortBy);
// //             },
// //           },
// //         ]
// //       );

// //       return;
// //     }

// //     // =====================================
// //     // STEP 9: BACKEND VALIDATION ERRORS
// //     // =====================================

// //     const serverMessage =
// //       data?.message ||
// //       data?.error ||
// //       data?.title ||
// //       data?.detail ||
// //       `Server returned HTTP ${response.status}.`;

// //     let additionalMessage = "";

// //     if (data?.request_group_id) {
// //       additionalMessage +=
// //         `\n\nRequest Group ID: ${data.request_group_id}`;
// //     }

// //     if (data?.original_total_classes != null) {
// //       additionalMessage +=
// //         `\n\nOriginal Total Classes: ${data.original_total_classes}`;
// //     }

// //     if (data?.requested_total_classes != null) {
// //       additionalMessage +=
// //         `\nRequested Total Classes: ${data.requested_total_classes}`;
// //     }

// //     if (
// //       Array.isArray(data?.missing_tutor_ids) &&
// //       data.missing_tutor_ids.length > 0
// //     ) {
// //       additionalMessage +=
// //         `\n\nMissing Tutor IDs: ${data.missing_tutor_ids.join(", ")}`;
// //     }

// //     if (data?.error) {
// //       additionalMessage += `\n\nDetails: ${data.error}`;
// //     }

// //     Alert.alert(
// //       `Request Failed (${response.status})`,
// //       `${serverMessage}${additionalMessage}`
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


// //   // ======================================================
// //   // FLATTEN BACKEND RESPONSE
// //   //
// //   // Backend: one object per tutor with common_slots[].
// //   // Backend already keeps only tutors having at least one
// //   // available slot, but it can also return non-available
// //   // slots (reschedule/preschedule), so only is_available
// //   // slots are shown. Backend sort order is preserved.
// //   // ======================================================

// //   const flattenedTutors = tutorsData.flatMap((tutor) => {
// //     const slots = Array.isArray(tutor?.common_slots) ? tutor.common_slots : [];

// //     return slots
// //       .filter(
// //         (slot) =>
// //           slot?.is_available === true &&
// //           String(slot?.day || "").trim() !== "" &&
// //           String(slot?.time || "").trim() !== ""
// //       )
// //       .map((slot, index) => {
// //         const day = String(slot.day).trim();
// //         const time = String(slot.time).trim();

// //         return {
// //           id: `${tutor.tutor_id}-${day}-${time}-${
// //             slot.lt_room_id ?? "room"
// //           }-${index}`,

// //           // TUTOR
// //           tutor_id: tutor?.tutor_id,
// //           tutor_name: tutor?.tutor_name || "Tutor",
// //           location: tutor?.location || "",
// //           qualification: tutor?.qualification || "",
// //           experience: tutor?.experience ?? "",
// //           teaching_mode: tutor?.teaching_mode || "Non-Visiting",

// //           // COURSE
// //           course_id: tutor?.course_id ?? Number(courseId),
// //           institute: tutor?.institute || "",
// //           grade: tutor?.grade || "",
// //           lab_completed: tutor?.lab_completed ?? null,
// //           previous_teachers: Array.isArray(tutor?.previous_teachers)
// //             ? tutor.previous_teachers
// //             : [],
// //           programming_languages: Array.isArray(tutor?.programming_languages)
// //             ? tutor.programming_languages
// //             : [],

// //           // PAYMENT / FEEDBACK
// //           hourly_rate: tutor?.hourly_rate ?? 0,
// //           average_rating: tutor?.average_rating ?? 0,
// //           total_reviews: tutor?.total_reviews ?? 0,

// //           // SLOT
// //           day,
// //           time,
// //           is_available: true,
// //           availability_message: slot?.availability_message || "Available",

// //           // LT ROOM
// //           lt_room_id: slot?.lt_room_id ?? null,
// //           lt_room_name: slot?.lt_room_name || "LT Room",
// //           lt_room_capacity: slot?.lt_room_capacity ?? 0,
// //           lt_booked_count: slot?.lt_booked_count ?? 0,
// //           lt_remaining_capacity: slot?.lt_remaining_capacity ?? 0,
// //         };
// //       });
// //   });

// //   // ======================================================
// //   // SEARCH FILTER
// //   // Supports tutor name, previous teacher name,
// //   // institute, qualification, programming language,
// //   // previous teacher institute and study year.
// //   // ======================================================

// //   const searchText = String(search || "").trim().toLowerCase();

// //   const filteredTutors = flattenedTutors.filter((item) => {
// //     if (!searchText) return true;

// //     const tutorName = String(item?.tutor_name || "").toLowerCase();
// //     const institute = String(item?.institute || "").toLowerCase();
// //     const qualification = String(item?.qualification || "").toLowerCase();

// //     const languages = (
// //       Array.isArray(item?.programming_languages)
// //         ? item.programming_languages
// //         : []
// //     )
// //       .map((language) => String(language?.language_name || "").toLowerCase())
// //       .join(" ");

// //     const previousTeachers = Array.isArray(item?.previous_teachers)
// //       ? item.previous_teachers
// //       : [];

// //     const previousTeacherMatches = previousTeachers.some((teacher) => {
// //       const teacherName = String(teacher?.teacher_name || "").toLowerCase();
// //       const teacherInstitute = String(teacher?.institute || "").toLowerCase();
// //       const studyYear = String(teacher?.study_year || "").toLowerCase();
// //       const description = String(teacher?.description || "").toLowerCase();

// //       return (
// //         teacherName.includes(searchText) ||
// //         teacherInstitute.includes(searchText) ||
// //         studyYear.includes(searchText) ||
// //         description.includes(searchText)
// //       );
// //     });

// //     return (
// //       tutorName.includes(searchText) ||
// //       institute.includes(searchText) ||
// //       qualification.includes(searchText) ||
// //       languages.includes(searchText) ||
// //       previousTeacherMatches
// //     );
// //   });

// //   // ======================================================
// //   // SORT BUTTON
// //   // ======================================================

// //   const renderSortButton = (option) => {
// //     const active = sortBy === option.key;

// //     return (
// //       <TouchableOpacity
// //         key={option.key}
// //         activeOpacity={0.8}
// //         style={[styles.sortButton, active && styles.sortButtonActive]}
// //         onPress={() => {
// //           if (sortBy === option.key) return;
// //           setSortBy(option.key);
// //         }}
// //       >
// //         <Text
// //           style={[styles.sortButtonText, active && styles.sortButtonTextActive]}
// //         >
// //           {option.label}
// //         </Text>
// //       </TouchableOpacity>
// //     );
// //   };

// //   // ======================================================
// //   // RENDER TUTOR
// //   // ======================================================

// //   const renderTutor = ({ item }) => {
// //     const selected = isSlotSelected(item);

// //     const tutorSelected = isTutorSelected(item?.tutor_id);

// //     const tutorSelectedSlots = getTutorSelectedSlots(item?.tutor_id);

// //     const rating = getRating(item);
// //     const reviews = getReviewCount(item);
// //     const institute = getInstitute(item);
// //     const grade = getGrade(item);
// //     const hourlyRate = getHourlyRate(item);
// //     const roomCapacity = getRoomCapacity(item);
// //     const bookedCount = getBookedCount(item);
// //     const remainingCapacity = getRemainingCapacity(item);

// //     const labCompleted = parseBoolean(item?.lab_completed);
// //     const languages = Array.isArray(item?.programming_languages)
// //       ? item.programming_languages
// //       : [];
// //     const previousTeachers = Array.isArray(item?.previous_teachers)
// //       ? item.previous_teachers
// //       : [];

// //     return (
// //       <View style={[styles.card, selected && styles.cardSelected]}>
// //         {/* HEADER */}
// //         <View style={styles.cardHeader}>
// //           <View style={styles.avatarContainer}>
// //             <Text style={styles.avatarText}>
// //               {item?.tutor_name ? item.tutor_name.charAt(0).toUpperCase() : "T"}
// //             </Text>
// //           </View>

// //           <View style={styles.headerInfo}>
// //             <Text style={styles.tutorName} numberOfLines={1}>
// //               {item?.tutor_name || "Tutor"}
// //             </Text>

// //             <View style={styles.ratingRow}>
// //               <Icon name="star" size={16} color="#F59E0B" />
// //               <Text style={styles.ratingVal}>{rating.toFixed(1)}</Text>
// //               <Text style={styles.reviewCount}>({reviews} reviews)</Text>
// //             </View>
// //           </View>

// //           <View style={[styles.checkbox, selected && styles.checkboxSelected]}>
// //             {selected && <Icon name="check" size={18} color="#FFFFFF" />}
// //           </View>
// //         </View>

// //         {/* INSTITUTE / GRADE */}
// //         <View style={styles.tutorInfoRow}>
// //           <View style={styles.infoItem}>
// //             <Icon name="school" size={15} color="#64748B" />
// //             <Text style={styles.infoText} numberOfLines={1}>
// //               {institute}
// //             </Text>
// //           </View>

// //           <View style={styles.infoItem}>
// //             <Icon name="grade" size={15} color="#64748B" />
// //             <Text style={styles.infoText}>Grade: {grade}</Text>
// //           </View>
// //         </View>

// //         {/* QUALIFICATION / EXPERIENCE */}
// //         <View style={styles.tutorInfoRow}>
// //           <View style={styles.infoItem}>
// //             <Icon name="workspace-premium" size={15} color="#64748B" />
// //             <Text style={styles.infoText} numberOfLines={1}>
// //               {item?.qualification || "Qualification unavailable"}
// //             </Text>
// //           </View>

// //           <View style={styles.infoItem}>
// //             <Icon name="work" size={15} color="#64748B" />
// //             <Text style={styles.infoText} numberOfLines={1}>
// //               {item?.experience !== "" && item?.experience != null
// //                 ? `${item.experience} years`
// //                 : "Experience N/A"}
// //             </Text>
// //           </View>
// //         </View>

// //         {/* LAB COMPLETED */}
// //         {labCompleted !== null && (
// //           <View style={styles.labRow}>
// //             <Icon
// //               name={labCompleted ? "check-circle" : "cancel"}
// //               size={16}
// //               color={labCompleted ? "#16A34A" : "#94A3B8"}
// //             />
// //             <Text
// //               style={[
// //                 styles.labText,
// //                 { color: labCompleted ? "#15803D" : "#64748B" },
// //               ]}
// //             >
// //               {labCompleted ? "Lab completed" : "Lab not completed"}
// //             </Text>
// //           </View>
// //         )}

// //         {/* PROGRAMMING LANGUAGES */}
// //         {languages.length > 0 && (
// //           <View style={styles.chipsSection}>
// //             <Text style={styles.chipsLabel}>Programming Languages</Text>
// //             <View style={styles.chipsWrap}>
// //               {languages.map((lang, index) => (
// //                 <View
// //                   key={`${lang?.language_id ?? index}-${index}`}
// //                   style={styles.languageChip}
// //                 >
// //                   <Text style={styles.languageChipText}>
// //                     {lang?.language_name || "Language"}
// //                   </Text>
// //                 </View>
// //               ))}
// //             </View>
// //           </View>
// //         )}

// //         {/* PREVIOUS TEACHERS */}
// //         {previousTeachers.length > 0 && (
// //           <View style={styles.chipsSection}>
// //             <Text style={styles.chipsLabel}>Previous Teachers</Text>
// //             {previousTeachers.slice(0, 3).map((teacher, index) => (
// //               <View
// //                 key={`${teacher?.previous_teacher_id ?? index}-${index}`}
// //                 style={styles.previousTeacherRow}
// //               >
// //                 <Icon name="person-outline" size={14} color="#64748B" />
// //                 <Text style={styles.previousTeacherText} numberOfLines={1}>
// //                   {teacher?.teacher_name || "Teacher"}
// //                   {teacher?.institute ? ` • ${teacher.institute}` : ""}
// //                   {teacher?.study_year ? ` • ${teacher.study_year}` : ""}
// //                 </Text>
// //               </View>
// //             ))}
// //             {previousTeachers.length > 3 && (
// //               <Text style={styles.moreText}>
// //                 +{previousTeachers.length - 3} more
// //               </Text>
// //             )}
// //           </View>
// //         )}

// //         {/* PAYMENT */}
// //         <View style={styles.feeRow}>
// //           <Icon name="payments" size={17} color={PRIMARY_COLOR} />
// //           <Text style={styles.feeText}>Rs. {hourlyRate} / hour</Text>
// //         </View>

// //         {/* LOCATION */}
// //         <View style={styles.locationContainer}>
// //           <View style={styles.metaRow}>
// //             <Icon name="place" size={17} color="#64748B" />
// //             <Text style={styles.metaText} numberOfLines={2}>
// //               {item?.location || "Tutor location unavailable"}
// //             </Text>
// //           </View>

// //           <View style={styles.modeBadge}>
// //             <Icon name="home" size={14} color={PRIMARY_COLOR} />
// //             <Text style={styles.modeBadgeText}>Non-Visiting</Text>
// //           </View>
// //         </View>

// //         {/* LT ROOM */}
// //         <View style={styles.ltRoomCard}>
// //           <View style={styles.ltRoomHeader}>
// //             <View style={styles.ltRoomTitleRow}>
// //               <Icon name="meeting-room" size={18} color={PRIMARY_COLOR} />
// //               <Text style={styles.ltRoomTitle}>
// //                 {item?.lt_room_name || "LT Room"}
// //               </Text>
// //             </View>

// //             <View style={styles.ltAvailableBadge}>
// //               <View style={styles.ltAvailableDot} />
// //               <Text style={styles.ltAvailableText}>Available</Text>
// //             </View>
// //           </View>

// //           <View style={styles.ltRoomStats}>
// //             <View style={styles.ltRoomStat}>
// //               <Icon name="groups" size={16} color="#64748B" />
// //               <Text style={styles.ltRoomStatText}>
// //                 Capacity: {roomCapacity}
// //               </Text>
// //             </View>

// //             <View style={styles.ltRoomStat}>
// //               <Icon name="person" size={16} color="#64748B" />
// //               <Text style={styles.ltRoomStatText}>Booked: {bookedCount}</Text>
// //             </View>

// //             <View style={styles.ltRoomStat}>
// //               <Icon name="event-seat" size={16} color={PRIMARY_COLOR} />
// //               <Text style={styles.ltRoomRemainingText}>
// //                 Remaining: {remainingCapacity}
// //               </Text>
// //             </View>
// //           </View>
// //         </View>

// //         {/* PLAN PROGRESS */}
// //         {tutorSelected && (
// //           <View style={styles.planProgressRow}>
// //             <Icon name="event-available" size={16} color={PRIMARY_COLOR} />
// //             <Text style={styles.planProgressText}>
// //               Selected slots: {tutorSelectedSlots.length} / {requiredSlots}{" "}
// //               per week
// //             </Text>
// //           </View>
// //         )}

// //         {/* SLOT */}
// //         <View
// //           style={[
// //             styles.slotCardAvailable,
// //             selected && styles.slotCardSelected,
// //           ]}
// //         >
// //           <View style={styles.slotHeaderRow}>
// //             <View style={styles.statusBadge}>
// //               <View style={styles.statusDot} />
// //               <Text style={styles.statusText}>
// //                 {selected ? "Slot Selected" : "Available Slot"}
// //               </Text>
// //             </View>
// //           </View>

// //           <View style={styles.slotDetailGrid}>
// //             <View style={styles.slotDetailItem}>
// //               <Icon name="event" size={16} color="#475569" />
// //               <Text style={styles.slotDetailText}>{item?.day}</Text>
// //             </View>

// //             <View style={styles.slotDetailItem}>
// //               <Icon name="schedule" size={16} color="#475569" />
// //               <Text style={styles.slotDetailText}>{item?.time}</Text>
// //             </View>
// //           </View>

// //           <Text style={styles.availabilityMessage}>
// //             {item?.availability_message || "LT room is available for this slot."}
// //           </Text>
// //         </View>

// //         {/* SELECT BUTTON */}
// //         <TouchableOpacity
// //           style={[
// //             styles.requestButton,
// //             selected && styles.requestButtonSelected,
// //           ]}
// //           activeOpacity={0.8}
// //           onPress={() => toggleTutorSelection(item)}
// //         >
// //           <Icon
// //             name={selected ? "check-circle" : "add-circle-outline"}
// //             size={18}
// //             color="#FFFFFF"
// //           />
// //           <Text style={styles.requestButtonText}>
// //             {selected
// //               ? "Slot Selected (tap to remove)"
// //               : tutorSelected
// //               ? `Add Slot (${tutorSelectedSlots.length}/${requiredSlots})`
// //               : "Select Slot"}
// //           </Text>
// //         </TouchableOpacity>
// //       </View>
// //     );
// //   };

// //   // ======================================================
// //   // MAIN UI
// //   // ======================================================

// //   return (
// //     <SafeAreaView style={styles.container}>
// //       <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />

// //       {/* TOP BAR */}
// //       <View style={styles.topBar}>
// //         <TouchableOpacity
// //           style={styles.backButton}
// //           onPress={() => navigation.goBack()}
// //           hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
// //         >
// //           <Icon name="arrow-back" size={22} color="#0F172A" />
// //         </TouchableOpacity>

// //         <View style={styles.titleContainer}>
// //           <Text style={styles.headerSubtitle}>NON-VISITING TUTOR</Text>
// //           <Text style={styles.headerTitle} numberOfLines={1}>
// //             {courseName || "Available Tutors"}
// //           </Text>
// //         </View>

// //         <View style={{ width: 40 }} />
// //       </View>

// //       {/* MODE INFORMATION */}
// //       <View style={styles.modeInformation}>
// //         <View style={styles.modeInformationIcon}>
// //           <Icon name="home" size={18} color={PRIMARY_COLOR} />
// //         </View>

// //         <View style={styles.modeInformationTextContainer}>
// //           <Text style={styles.modeInformationTitle}>Non-Visiting Learning</Text>
// //           <Text style={styles.modeInformationText}>
// //             You will attend your class at the tutor's location in an available
// //             LT room.
// //           </Text>
// //         </View>
// //       </View>

// //       {/* PLAN REQUIREMENT BANNER */}
// //       <View style={styles.planBanner}>
// //         <Icon name="info-outline" size={18} color={PRIMARY_COLOR} />

// //         <View style={styles.planBannerTextContainer}>
// //           <Text style={styles.planBannerTitle}>
// //             {planTypeState === "Accelerated"
// //               ? "Fast Track Plan"
// //               : "Normal Plan"}{" "}
// //             · select {requiredSlots} slot{requiredSlots > 1 ? "s" : ""} per
// //             tutor
// //           </Text>

// //           <Text style={styles.planBannerText}>
// //             Only tutors with at least {requiredSlots} common free weekly slot
// //             {requiredSlots > 1 ? "s" : ""} are shown. Tap {requiredSlots}{" "}
// //             common slot{requiredSlots > 1 ? "s" : ""} on a tutor card to build
// //             the weekly schedule, then send the request.
// //           </Text>
// //         </View>
// //       </View>

// //       {/* SEARCH */}
// //       <View style={styles.searchSection}>
// //         <View style={styles.searchInputContainer}>
// //           <Icon name="search" size={20} color="#94A3B8" />

// //           <TextInput
// //             placeholder="Search tutor, previous tutor, institute..."
// //             placeholderTextColor="#94A3B8"
// //             value={search}
// //             onChangeText={setSearch}
// //             style={styles.searchInput}
// //             clearButtonMode="while-editing"
// //           />

// //           {search.length > 0 && Platform.OS !== "ios" && (
// //             <TouchableOpacity onPress={() => setSearch("")}>
// //               <Icon name="close" size={18} color="#94A3B8" />
// //             </TouchableOpacity>
// //           )}
// //         </View>
// //       </View>

// //       {/* SORT */}
// //       <View style={styles.sortSection}>
// //         <Text style={styles.sortLabel}>Sort by:</Text>
// //         <View style={styles.sortButtonsRow}>
// //           {SORT_OPTIONS.map(renderSortButton)}
// //         </View>
// //       </View>

// //       {/* SELECTED TUTOR SUMMARY */}
// //       {selectedTutors.length > 0 && (
// //         <View style={styles.selectionBar}>
// //           <View style={styles.selectionInfo}>
// //             <View style={styles.selectionCountCircle}>
// //               <Text style={styles.selectionCountText}>
// //                 {selectedTutors.length}
// //               </Text>
// //             </View>

// //             <View style={styles.selectionTextContainer}>
// //               <Text style={styles.selectionTitle}>
// //                 Tutor{selectedTutors.length === 1 ? "" : "s"} Selected
// //               </Text>

// //               <Text style={styles.selectionSubtitle} numberOfLines={1}>
// //                 {requiredSlots} slot(s) per week per tutor
// //               </Text>
// //             </View>
// //           </View>

// //           <View style={styles.selectionActions}>
// //             <TouchableOpacity
// //               onPress={clearSelectedTutors}
// //               style={styles.clearButton}
// //             >
// //               <Icon name="clear" size={18} color="#64748B" />
// //             </TouchableOpacity>

// //             <TouchableOpacity
// //               onPress={openRequestModal}
// //               style={styles.continueButton}
// //             >
// //               <Text style={styles.continueButtonText}>Continue</Text>
// //               <Icon name="arrow-forward" size={17} color="#FFFFFF" />
// //             </TouchableOpacity>
// //           </View>
// //         </View>
// //       )}

// //       {/* TUTOR LIST */}
// //       {loading ? (
// //         <View style={styles.centerContainer}>
// //           <ActivityIndicator size="large" color={PRIMARY_COLOR} />
// //           <Text style={styles.loadingText}>Finding available tutors...</Text>
// //         </View>
// //       ) : (
// //         <FlatList
// //           data={filteredTutors}
// //           keyExtractor={(item) => String(item.id)}
// //           renderItem={renderTutor}
// //           extraData={selectedTutors}
// //           contentContainerStyle={[
// //             styles.listContent,
// //             selectedTutors.length > 0 && styles.listContentWithSelection,
// //           ]}
// //           showsVerticalScrollIndicator={false}
// //           keyboardShouldPersistTaps="handled"
// //           ListEmptyComponent={
// //             <View style={styles.emptyContainer}>
// //               <View style={styles.emptyIconCircle}>
// //                 <Icon name="meeting-room" size={32} color="#94A3B8" />
// //               </View>

// //               <Text style={styles.emptyTitle}>No Tutors Available</Text>

// //               <Text style={styles.emptySubtext}>
// //                 {search
// //                   ? "No tutor matches your search."
// //                   : emptyMessage || DEFAULT_EMPTY_MESSAGE}
// //               </Text>
// //             </View>
// //           }
// //         />
// //       )}

// //       {/* REQUEST MODAL */}
// //       <Modal
// //         visible={requestModal}
// //         transparent
// //         animationType="fade"
// //         onRequestClose={closeRequestModal}
// //       >
// //         <View style={styles.modalOverlay}>
// //           <View style={styles.modalCard}>
// //             {/* MODAL HEADER */}
// //             <View style={styles.modalHeader}>
// //               <View style={styles.modalHeaderTextContainer}>
// //                 <Text style={styles.modalHeaderTitle}>Class Request</Text>
// //                 <Text style={styles.modalHeaderSubtitle}>
// //                   {selectedTutors.length} tutor
// //                   {selectedTutors.length === 1 ? "" : "s"} selected
// //                 </Text>
// //               </View>

// //               <TouchableOpacity
// //                 onPress={closeRequestModal}
// //                 disabled={requestLoading}
// //                 style={styles.modalCloseButton}
// //               >
// //                 <Icon name="close" size={20} color="#64748B" />
// //               </TouchableOpacity>
// //             </View>

// //             <ScrollView
// //               showsVerticalScrollIndicator={false}
// //               keyboardShouldPersistTaps="handled"
// //               contentContainerStyle={styles.modalBody}
// //             >
// //               {/* SELECTED TUTORS */}
// //               <Text style={styles.fieldLabel}>Selected Tutors</Text>

// //               <View style={styles.selectedTutorsContainer}>
// //                 {selectedTutors.map((tutor, index) => (
// //                   <View
// //                     key={`${tutor.tutor_id}-${index}`}
// //                     style={styles.selectedTutorRow}
// //                   >
// //                     <View style={styles.selectedTutorAvatar}>
// //                       <Text style={styles.selectedTutorAvatarText}>
// //                         {tutor?.tutor_name
// //                           ? tutor.tutor_name.charAt(0).toUpperCase()
// //                           : "T"}
// //                       </Text>
// //                     </View>

// //                     <View style={styles.selectedTutorInfo}>
// //                       <Text style={styles.selectedTutorName} numberOfLines={1}>
// //                         {tutor.tutor_name}
// //                       </Text>

// //                       <Text
// //                         style={styles.selectedTutorDetails}
// //                         numberOfLines={1}
// //                       >
// //                         {tutor.institute || "Institute unavailable"}
// //                       </Text>

// //                       <Text style={styles.selectedTutorRoom} numberOfLines={1}>
// //                         {tutor.lt_room_name || "LT Room"} • Remaining:{" "}
// //                         {tutor.lt_remaining_capacity}
// //                       </Text>

// //                       {(tutor.slots || []).map((slot, slotIndex) => (
// //                         <Text
// //                           key={`${slot.day}-${slot.time}-${slotIndex}`}
// //                           style={styles.selectedTutorDetails}
// //                         >
// //                           Slot {slotIndex + 1}: {slot.day} • {slot.time}
// //                         </Text>
// //                       ))}
// //                     </View>

// //                     <TouchableOpacity
// //                       disabled={requestLoading}
// //                       onPress={() => removeTutorCompletely(tutor.tutor_id)}
// //                       style={styles.removeTutorButton}
// //                     >
// //                       <Icon name="close" size={18} color="#64748B" />
// //                     </TouchableOpacity>
// //                   </View>
// //                 ))}
// //               </View>

// //               {/* SELECTED SLOTS */}
// //               <View style={styles.summaryCard}>
// //                 <Text style={styles.summaryTitle}>
// //                   Weekly Schedule ({requiredSlots} slot
// //                   {requiredSlots > 1 ? "s" : ""} per week per tutor)
// //                 </Text>

// //                 {selectedTutors.map((tutor, tutorIndex) => (
// //                   <View
// //                     key={`${tutor.tutor_id}-${tutorIndex}`}
// //                     style={{ marginTop: 6 }}
// //                   >
// //                     <View style={styles.summaryRow}>
// //                       <Icon name="person" size={16} color={PRIMARY_COLOR} />
// //                       <Text style={styles.summaryText}>
// //                         {tutorIndex + 1}. {tutor.tutor_name}
// //                       </Text>
// //                     </View>

// //                     {(tutor.slots || []).map((slot, slotIndex) => (
// //                       <View
// //                         key={`${slot.day}-${slot.time}-${slotIndex}`}
// //                         style={[styles.summaryRow, { marginLeft: 22 }]}
// //                       >
// //                         <Text style={styles.summaryText}>
// //                           Slot {slotIndex + 1}: {slot.day} • {slot.time}
// //                         </Text>
// //                       </View>
// //                     ))}
// //                   </View>
// //                 ))}

// //                 <View style={styles.summaryModeRow}>
// //                   <Icon name="home" size={16} color={PRIMARY_COLOR} />
// //                   <Text style={styles.summaryModeText}>
// //                     Student will visit the tutor's location
// //                   </Text>
// //                 </View>

// //                 <View style={styles.summaryModeRow}>
// //                   <Icon name="meeting-room" size={16} color={PRIMARY_COLOR} />
// //                   <Text style={styles.summaryModeText}>
// //                     LT room availability confirmed
// //                   </Text>
// //                 </View>
// //               </View>

// //               {/* INFO */}
// //               <View style={styles.infoNotice}>
// //                 <Icon name="info-outline" size={18} color={PRIMARY_COLOR} />
// //                 <Text style={styles.infoNoticeText}>
// //                   The first selected tutor will receive your request first. If
// //                   the tutor does not accept within 2 minutes, the request can
// //                   move to the next selected tutor.
// //                 </Text>
// //               </View>

// //               {/* ===================================== */}
// //               {/* LEARNING MODE */}
// //               {/* ===================================== */}

// //               {/* <Text style={styles.fieldLabel}>Learning Mode</Text>

// //               <View style={styles.segmentedControl}>
// //                 <TouchableOpacity
// //                   style={[
// //                     styles.segmentButton,
// //                     learningMode === "FullTime" && styles.segmentButtonActive,
// //                   ]}
// //                   onPress={() => setLearningMode("FullTime")}
// //                   disabled={requestLoading}
// //                 >
// //                   <Text
// //                     style={[
// //                       styles.segmentText,
// //                       learningMode === "FullTime" && styles.segmentTextActive,
// //                     ]}
// //                   >
// //                     Full Time
// //                   </Text>
// //                 </TouchableOpacity>

// //                 <TouchableOpacity
// //                   style={[
// //                     styles.segmentButton,
// //                     learningMode === "SpecificTime" &&
// //                       styles.segmentButtonActive,
// //                   ]}
// //                   onPress={() => setLearningMode("SpecificTime")}
// //                   disabled={requestLoading}
// //                 >
// //                   <Text
// //                     style={[
// //                       styles.segmentText,
// //                       learningMode === "SpecificTime" &&
// //                         styles.segmentTextActive,
// //                     ]}
// //                   >
// //                     Specific Time
// //                   </Text>
// //                 </TouchableOpacity>
// //               </View> */}

// //               {/* DURATION */}
// //               {/* {learningMode === "SpecificTime" && (
// //                 <View style={styles.durationSection}>
// //                   <Text style={styles.fieldLabel}>Duration Value</Text>

// //                   <View style={styles.textInputWrapper}>
// //                     <Icon
// //                       name="timer"
// //                       size={18}
// //                       color="#94A3B8"
// //                       style={{ marginRight: 8 }}
// //                     />

// //                     <TextInput
// //                       placeholder="e.g. 4"
// //                       placeholderTextColor="#94A3B8"
// //                       keyboardType="numeric"
// //                       value={learningDuration}
// //                       onChangeText={setLearningDuration}
// //                       style={styles.modalTextInput}
// //                       editable={!requestLoading}
// //                     />
// //                   </View>

// //                   <Text style={[styles.fieldLabel, { marginTop: 14 }]}>
// //                     Duration Unit
// //                   </Text>

// //                   <View style={styles.unitChipContainer}>
// //                     {DURATION_UNITS.map((unit) => {
// //                       const isSelected = learningDurationUnit === unit;

// //                       return (
// //                         <TouchableOpacity
// //                           key={unit}
// //                           style={[
// //                             styles.unitChip,
// //                             isSelected && styles.unitChipSelected,
// //                           ]}
// //                           onPress={() => setLearningDurationUnit(unit)}
// //                           disabled={requestLoading}
// //                         >
// //                           <Text
// //                             style={[
// //                               styles.unitChipText,
// //                               isSelected && styles.unitChipTextSelected,
// //                             ]}
// //                           >
// //                             {unit}
// //                           </Text>
// //                         </TouchableOpacity>
// //                       );
// //                     })}
// //                   </View>
// //                 </View>
// //               )} */}

// //               <Text style={styles.fieldLabel}>Enrolled course plan</Text>
// //               <Text style={{ color: "#64748B", fontSize: 13, marginBottom: 12 }}>
// //                 {planType === "Accelerated" ? "Fast track" : "Normal"}: {planWeeks} weeks · {planClassesPerWeek} class(es) per week · 16 classes total. The saved plan will be used. Matching weekly availability is required.
// //               </Text>

// //               {/* MODAL ACTIONS */}
// //               <View style={styles.modalActions}>
// //                 <TouchableOpacity
// //                   disabled={requestLoading}
// //                   style={[
// //                     styles.submitButton,
// //                     requestLoading && styles.disabledButton,
// //                   ]}
// //                   onPress={sendRequest}
// //                 >
// //                   {requestLoading ? (
// //                     <ActivityIndicator size="small" color="#FFFFFF" />
// //                   ) : (
// //                     <>
// //                       <Icon
// //                         name="send"
// //                         size={17}
// //                         color="#FFFFFF"
// //                         style={{ marginRight: 7 }}
// //                       />
// //                       <Text style={styles.submitButtonText}>
// //                         Send Request to {selectedTutors.length} Tutor
// //                         {selectedTutors.length === 1 ? "" : "s"}
// //                       </Text>
// //                     </>
// //                   )}
// //                 </TouchableOpacity>

// //                 <TouchableOpacity
// //                   disabled={requestLoading}
// //                   style={styles.cancelButton}
// //                   onPress={closeRequestModal}
// //                 >
// //                   <Text style={styles.cancelButtonText}>Cancel</Text>
// //                 </TouchableOpacity>
// //               </View>
// //             </ScrollView>
// //           </View>
// //         </View>
// //       </Modal>
// //     </SafeAreaView>
// //   );
// // };

// // // ======================================================
// // // STYLES
// // // ======================================================

// // const styles = StyleSheet.create({
// //   container: {
// //     flex: 1,
// //     backgroundColor: "#F8FAFC",
// //   },

// //   // TOP BAR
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

// //   titleContainer: {
// //     alignItems: "center",
// //     flex: 1,
// //   },

// //   headerSubtitle: {
// //     fontSize: 10,
// //     fontWeight: "700",
// //     color: PRIMARY_COLOR,
// //     textTransform: "uppercase",
// //     letterSpacing: 0.6,
// //   },

// //   headerTitle: {
// //     fontSize: 16,
// //     fontWeight: "700",
// //     color: "#0F172A",
// //     marginTop: 2,
// //   },

// //   // MODE INFORMATION
// //   modeInformation: {
// //     marginHorizontal: 16,
// //     marginTop: 12,
// //     padding: 11,
// //     borderRadius: 12,
// //     backgroundColor: "#F0FDFA",
// //     borderWidth: 1,
// //     borderColor: "#CCFBF1",
// //     flexDirection: "row",
// //     alignItems: "center",
// //   },

// //   modeInformationIcon: {
// //     width: 34,
// //     height: 34,
// //     borderRadius: 17,
// //     backgroundColor: "#FFFFFF",
// //     alignItems: "center",
// //     justifyContent: "center",
// //   },

// //   modeInformationTextContainer: {
// //     flex: 1,
// //     marginLeft: 9,
// //   },

// //   modeInformationTitle: {
// //     fontSize: 12,
// //     fontWeight: "700",
// //     color: "#115E59",
// //   },

// //   modeInformationText: {
// //     fontSize: 11,
// //     color: "#0F766E",
// //     marginTop: 2,
// //     lineHeight: 16,
// //   },

// //   // SEARCH
// //   searchSection: {
// //     paddingHorizontal: 16,
// //     paddingTop: 12,
// //     paddingBottom: 8,
// //   },

// //   searchInputContainer: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     backgroundColor: "#FFFFFF",
// //     borderRadius: 12,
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

// //   // SORT
// //   sortSection: {
// //     paddingHorizontal: 16,
// //     paddingBottom: 12,
// //     paddingTop: 4,
// //     backgroundColor: "#F8FAFC",
// //   },

// //   sortLabel: {
// //     fontSize: 13,
// //     fontWeight: "700",
// //     color: "#334155",
// //     marginBottom: 8,
// //   },

// //   sortButtonsRow: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     justifyContent: "space-between",
// //   },

// //   sortButton: {
// //     flex: 1,
// //     height: 38,
// //     borderRadius: 20,
// //     borderWidth: 1,
// //     borderColor: "#CBD5E1",
// //     backgroundColor: "#F1F5F9",
// //     alignItems: "center",
// //     justifyContent: "center",
// //     marginHorizontal: 3,
// //   },

// //   sortButtonActive: {
// //     backgroundColor: PRIMARY_COLOR,
// //     borderColor: PRIMARY_COLOR,
// //   },

// //   sortButtonText: {
// //     fontSize: 12,
// //     fontWeight: "600",
// //     color: "#475569",
// //   },

// //   sortButtonTextActive: {
// //     color: "#FFFFFF",
// //     fontWeight: "700",
// //   },

// //   // SELECTION BAR
// //   selectionBar: {
// //     marginHorizontal: 16,
// //     marginBottom: 10,
// //     paddingHorizontal: 10,
// //     paddingVertical: 10,
// //     borderRadius: 12,
// //     backgroundColor: "#FFFFFF",
// //     borderWidth: 1,
// //     borderColor: "#D1FAE5",
// //     flexDirection: "row",
// //     alignItems: "center",
// //     justifyContent: "space-between",
// //   },

// //   selectionInfo: {
// //     flex: 1,
// //     flexDirection: "row",
// //     alignItems: "center",
// //   },

// //   selectionCountCircle: {
// //     width: 34,
// //     height: 34,
// //     borderRadius: 17,
// //     backgroundColor: PRIMARY_COLOR,
// //     alignItems: "center",
// //     justifyContent: "center",
// //   },

// //   selectionCountText: {
// //     color: "#FFFFFF",
// //     fontSize: 14,
// //     fontWeight: "700",
// //   },

// //   selectionTextContainer: {
// //     flex: 1,
// //     marginLeft: 9,
// //   },

// //   selectionTitle: {
// //     fontSize: 13,
// //     fontWeight: "700",
// //     color: "#0F172A",
// //   },

// //   selectionSubtitle: {
// //     fontSize: 11,
// //     color: "#64748B",
// //     marginTop: 2,
// //   },

// //   selectionActions: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     marginLeft: 8,
// //   },

// //   clearButton: {
// //     width: 36,
// //     height: 36,
// //     borderRadius: 18,
// //     alignItems: "center",
// //     justifyContent: "center",
// //     backgroundColor: "#F1F5F9",
// //     marginRight: 6,
// //   },

// //   continueButton: {
// //     height: 36,
// //     paddingHorizontal: 12,
// //     borderRadius: 9,
// //     backgroundColor: PRIMARY_COLOR,
// //     flexDirection: "row",
// //     alignItems: "center",
// //     justifyContent: "center",
// //   },

// //   continueButtonText: {
// //     color: "#FFFFFF",
// //     fontSize: 12,
// //     fontWeight: "700",
// //     marginRight: 5,
// //   },

// //   // LOADING
// //   centerContainer: {
// //     flex: 1,
// //     justifyContent: "center",
// //     alignItems: "center",
// //     padding: 24,
// //   },

// //   loadingText: {
// //     marginTop: 12,
// //     color: "#64748B",
// //     fontSize: 14,
// //     fontWeight: "500",
// //   },

// //   // LIST
// //   listContent: {
// //     paddingHorizontal: 16,
// //     paddingBottom: 40,
// //   },

// //   listContentWithSelection: {
// //     paddingBottom: 60,
// //   },

// //   // CARD
// //   card: {
// //     backgroundColor: "#FFFFFF",
// //     borderRadius: 16,
// //     padding: 16,
// //     marginBottom: 16,
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //     shadowColor: "#0F172A",
// //     shadowOffset: { width: 0, height: 2 },
// //     shadowOpacity: 0.04,
// //     shadowRadius: 8,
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

// //   avatarContainer: {
// //     width: 44,
// //     height: 44,
// //     borderRadius: 22,
// //     backgroundColor: "#EFF6FF",
// //     borderWidth: 1,
// //     borderColor: "#DBEAFE",
// //     alignItems: "center",
// //     justifyContent: "center",
// //   },

// //   avatarText: {
// //     fontSize: 18,
// //     fontWeight: "700",
// //     color: PRIMARY_COLOR,
// //   },

// //   headerInfo: {
// //     flex: 1,
// //     marginLeft: 12,
// //     marginRight: 8,
// //   },

// //   tutorName: {
// //     fontSize: 16,
// //     fontWeight: "700",
// //     color: "#0F172A",
// //   },

// //   ratingRow: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     marginTop: 2,
// //   },

// //   ratingVal: {
// //     fontSize: 13,
// //     fontWeight: "700",
// //     color: "#0F172A",
// //     marginLeft: 4,
// //   },

// //   reviewCount: {
// //     fontSize: 13,
// //     color: "#64748B",
// //     marginLeft: 4,
// //   },

// //   // CHECKBOX
// //   checkbox: {
// //     width: 26,
// //     height: 26,
// //     borderRadius: 13,
// //     borderWidth: 2,
// //     borderColor: "#CBD5E1",
// //     alignItems: "center",
// //     justifyContent: "center",
// //   },

// //   checkboxSelected: {
// //     backgroundColor: PRIMARY_COLOR,
// //     borderColor: PRIMARY_COLOR,
// //   },

// //   // TUTOR INFO
// //   tutorInfoRow: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     marginTop: 12,
// //     paddingTop: 10,
// //     borderTopWidth: 1,
// //     borderTopColor: "#F1F5F9",
// //   },

// //   infoItem: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     flex: 1,
// //     marginRight: 8,
// //   },

// //   infoText: {
// //     flex: 1,
// //     fontSize: 12,
// //     color: "#475569",
// //     marginLeft: 5,
// //   },

// //   // LAB / LANGUAGES / PREVIOUS TEACHERS
// //   labRow: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     marginTop: 10,
// //   },

// //   labText: {
// //     fontSize: 12,
// //     fontWeight: "600",
// //     marginLeft: 6,
// //   },

// //   chipsSection: {
// //     marginTop: 10,
// //   },

// //   chipsLabel: {
// //     fontSize: 11,
// //     fontWeight: "700",
// //     color: "#64748B",
// //     textTransform: "uppercase",
// //     marginBottom: 5,
// //   },

// //   chipsWrap: {
// //     flexDirection: "row",
// //     flexWrap: "wrap",
// //   },

// //   languageChip: {
// //     backgroundColor: "#EFF6FF",
// //     borderWidth: 1,
// //     borderColor: "#DBEAFE",
// //     borderRadius: 8,
// //     paddingHorizontal: 8,
// //     paddingVertical: 4,
// //     marginRight: 6,
// //     marginBottom: 6,
// //   },

// //   languageChipText: {
// //     fontSize: 11,
// //     fontWeight: "600",
// //     color: "#1D4ED8",
// //   },

// //   previousTeacherRow: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     marginTop: 3,
// //   },

// //   previousTeacherText: {
// //     flex: 1,
// //     fontSize: 12,
// //     color: "#475569",
// //     marginLeft: 5,
// //   },

// //   moreText: {
// //     fontSize: 11,
// //     color: "#94A3B8",
// //     marginTop: 3,
// //   },

// //   // FEE
// //   feeRow: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     marginTop: 10,
// //   },

// //   feeText: {
// //     fontSize: 13,
// //     fontWeight: "700",
// //     color: PRIMARY_COLOR,
// //     marginLeft: 6,
// //   },

// //   // LOCATION
// //   locationContainer: {
// //     marginTop: 9,
// //     paddingTop: 9,
// //     borderTopWidth: 1,
// //     borderTopColor: "#F1F5F9",
// //     flexDirection: "row",
// //     alignItems: "center",
// //     justifyContent: "space-between",
// //   },

// //   metaRow: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     flex: 1,
// //     marginRight: 8,
// //   },

// //   metaText: {
// //     flex: 1,
// //     fontSize: 12,
// //     color: "#475569",
// //     marginLeft: 6,
// //   },

// //   modeBadge: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     paddingHorizontal: 8,
// //     paddingVertical: 5,
// //     borderRadius: 8,
// //     backgroundColor: "#F0FDFA",
// //     borderWidth: 1,
// //     borderColor: "#CCFBF1",
// //   },

// //   modeBadgeText: {
// //     fontSize: 10,
// //     fontWeight: "700",
// //     color: "#0F766E",
// //     marginLeft: 4,
// //   },

// //   // LT ROOM
// //   ltRoomCard: {
// //     marginTop: 12,
// //     padding: 12,
// //     borderRadius: 12,
// //     backgroundColor: "#F8FAFC",
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //   },

// //   ltRoomHeader: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     justifyContent: "space-between",
// //   },

// //   ltRoomTitleRow: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     flex: 1,
// //   },

// //   ltRoomTitle: {
// //     fontSize: 13,
// //     fontWeight: "700",
// //     color: "#0F172A",
// //     marginLeft: 7,
// //   },

// //   ltAvailableBadge: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     paddingHorizontal: 7,
// //     paddingVertical: 4,
// //     borderRadius: 7,
// //     backgroundColor: "#DCFCE7",
// //   },

// //   ltAvailableDot: {
// //     width: 6,
// //     height: 6,
// //     borderRadius: 3,
// //     backgroundColor: "#16A34A",
// //     marginRight: 5,
// //   },

// //   ltAvailableText: {
// //     fontSize: 10,
// //     fontWeight: "700",
// //     color: "#15803D",
// //   },

// //   ltRoomStats: {
// //     flexDirection: "row",
// //     flexWrap: "wrap",
// //     marginTop: 9,
// //   },

// //   ltRoomStat: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     marginRight: 12,
// //     marginTop: 4,
// //   },

// //   ltRoomStatText: {
// //     fontSize: 11,
// //     color: "#64748B",
// //     marginLeft: 4,
// //   },

// //   ltRoomRemainingText: {
// //     fontSize: 11,
// //     fontWeight: "700",
// //     color: PRIMARY_COLOR,
// //     marginLeft: 4,
// //   },

// //   // SLOT
// //   slotCardAvailable: {
// //     borderRadius: 12,
// //     padding: 12,
// //     marginTop: 12,
// //     backgroundColor: "#F0FDF4",
// //     borderWidth: 1,
// //     borderColor: "#DCFCE7",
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

// //   planBannerTextContainer: {
// //     flex: 1,
// //     marginLeft: 8,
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

// //   slotHeaderRow: {
// //     flexDirection: "row",
// //     justifyContent: "space-between",
// //     alignItems: "center",
// //   },

// //   statusBadge: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     paddingHorizontal: 8,
// //     paddingVertical: 4,
// //     borderRadius: 6,
// //     backgroundColor: "#DCFCE7",
// //   },

// //   statusDot: {
// //     width: 6,
// //     height: 6,
// //     borderRadius: 3,
// //     marginRight: 6,
// //     backgroundColor: "#16A34A",
// //   },

// //   statusText: {
// //     fontSize: 12,
// //     fontWeight: "600",
// //     color: "#15803D",
// //   },

// //   slotDetailGrid: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     marginTop: 8,
// //   },

// //   slotDetailItem: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     marginRight: 16,
// //   },

// //   slotDetailText: {
// //     fontSize: 13,
// //     fontWeight: "600",
// //     color: "#334155",
// //     marginLeft: 6,
// //   },

// //   availabilityMessage: {
// //     fontSize: 11,
// //     color: "#15803D",
// //     marginTop: 8,
// //     lineHeight: 16,
// //   },

// //   // REQUEST BUTTON
// //   requestButton: {
// //     backgroundColor: PRIMARY_COLOR,
// //     borderRadius: 10,
// //     height: 44,
// //     flexDirection: "row",
// //     alignItems: "center",
// //     justifyContent: "center",
// //     marginTop: 14,
// //   },

// //   requestButtonSelected: {
// //     backgroundColor: "#15803D",
// //   },

// //   requestButtonText: {
// //     color: "#FFFFFF",
// //     fontSize: 14,
// //     fontWeight: "600",
// //     marginLeft: 6,
// //   },

// //   // EMPTY
// //   emptyContainer: {
// //     alignItems: "center",
// //     justifyContent: "center",
// //     paddingVertical: 48,
// //     paddingHorizontal: 24,
// //   },

// //   emptyIconCircle: {
// //     width: 64,
// //     height: 64,
// //     borderRadius: 32,
// //     backgroundColor: "#F1F5F9",
// //     alignItems: "center",
// //     justifyContent: "center",
// //     marginBottom: 12,
// //   },

// //   emptyTitle: {
// //     fontSize: 16,
// //     fontWeight: "700",
// //     color: "#0F172A",
// //   },

// //   emptySubtext: {
// //     fontSize: 13,
// //     color: "#64748B",
// //     textAlign: "center",
// //     marginTop: 4,
// //     lineHeight: 18,
// //   },

// //   // MODAL
// //   modalOverlay: {
// //     flex: 1,
// //     backgroundColor: "rgba(15, 23, 42, 0.5)",
// //     justifyContent: "center",
// //     padding: 20,
// //   },

// //   modalCard: {
// //     backgroundColor: "#FFFFFF",
// //     borderRadius: 20,
// //     maxHeight: "88%",
// //     shadowColor: "#000",
// //     shadowOffset: { width: 0, height: 10 },
// //     shadowOpacity: 0.15,
// //     shadowRadius: 20,
// //     elevation: 10,
// //     overflow: "hidden",
// //   },

// //   modalHeader: {
// //     flexDirection: "row",
// //     justifyContent: "space-between",
// //     alignItems: "center",
// //     paddingHorizontal: 20,
// //     paddingVertical: 16,
// //     borderBottomWidth: 1,
// //     borderBottomColor: "#F1F5F9",
// //   },

// //   modalHeaderTextContainer: {
// //     flex: 1,
// //   },

// //   modalHeaderTitle: {
// //     fontSize: 18,
// //     fontWeight: "700",
// //     color: "#0F172A",
// //   },

// //   modalHeaderSubtitle: {
// //     fontSize: 12,
// //     color: "#64748B",
// //     marginTop: 2,
// //   },

// //   modalCloseButton: {
// //     padding: 4,
// //   },

// //   modalBody: {
// //     padding: 20,
// //   },

// //   // SELECTED TUTORS
// //   selectedTutorsContainer: {
// //     marginBottom: 16,
// //   },

// //   selectedTutorRow: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     backgroundColor: "#F8FAFC",
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //     borderRadius: 10,
// //     padding: 9,
// //     marginBottom: 7,
// //   },

// //   selectedTutorAvatar: {
// //     width: 34,
// //     height: 34,
// //     borderRadius: 17,
// //     backgroundColor: "#EFF6FF",
// //     alignItems: "center",
// //     justifyContent: "center",
// //   },

// //   selectedTutorAvatarText: {
// //     fontSize: 14,
// //     fontWeight: "700",
// //     color: PRIMARY_COLOR,
// //   },

// //   selectedTutorInfo: {
// //     flex: 1,
// //     marginLeft: 9,
// //   },

// //   selectedTutorName: {
// //     fontSize: 13,
// //     fontWeight: "700",
// //     color: "#0F172A",
// //   },

// //   selectedTutorDetails: {
// //     fontSize: 11,
// //     color: "#64748B",
// //     marginTop: 2,
// //   },

// //   selectedTutorRoom: {
// //     fontSize: 10,
// //     fontWeight: "600",
// //     color: PRIMARY_COLOR,
// //     marginTop: 2,
// //   },

// //   removeTutorButton: {
// //     width: 32,
// //     height: 32,
// //     borderRadius: 16,
// //     backgroundColor: "#E2E8F0",
// //     alignItems: "center",
// //     justifyContent: "center",
// //   },

// //   // SUMMARY
// //   summaryCard: {
// //     backgroundColor: "#F8FAFC",
// //     borderRadius: 12,
// //     padding: 12,
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //     marginBottom: 16,
// //   },

// //   summaryTitle: {
// //     fontSize: 12,
// //     fontWeight: "700",
// //     color: "#64748B",
// //     textTransform: "uppercase",
// //     marginBottom: 8,
// //   },

// //   summaryRow: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     marginBottom: 4,
// //   },

// //   summaryText: {
// //     fontSize: 13,
// //     fontWeight: "600",
// //     color: "#0F172A",
// //     marginLeft: 8,
// //   },

// //   summaryModeRow: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     marginTop: 6,
// //     paddingTop: 7,
// //     borderTopWidth: 1,
// //     borderTopColor: "#E2E8F0",
// //   },

// //   summaryModeText: {
// //     flex: 1,
// //     fontSize: 12,
// //     fontWeight: "600",
// //     color: "#0F766E",
// //     marginLeft: 8,
// //   },

// //   // INFO NOTICE
// //   infoNotice: {
// //     flexDirection: "row",
// //     alignItems: "flex-start",
// //     backgroundColor: "#F0FDFA",
// //     borderWidth: 1,
// //     borderColor: "#CCFBF1",
// //     borderRadius: 10,
// //     padding: 11,
// //     marginBottom: 16,
// //   },

// //   infoNoticeText: {
// //     flex: 1,
// //     fontSize: 12,
// //     lineHeight: 17,
// //     color: "#115E59",
// //     marginLeft: 8,
// //   },

// //   // FORM
// //   fieldLabel: {
// //     fontSize: 13,
// //     fontWeight: "600",
// //     color: "#334155",
// //     marginBottom: 8,
// //   },

// //   segmentedControl: {
// //     flexDirection: "row",
// //     backgroundColor: "#F1F5F9",
// //     borderRadius: 10,
// //     padding: 3,
// //     marginBottom: 16,
// //   },

// //   segmentButton: {
// //     flex: 1,
// //     paddingVertical: 10,
// //     alignItems: "center",
// //     borderRadius: 8,
// //   },

// //   segmentButtonActive: {
// //     backgroundColor: "#FFFFFF",
// //     shadowColor: "#000",
// //     shadowOffset: { width: 0, height: 1 },
// //     shadowOpacity: 0.08,
// //     shadowRadius: 2,
// //     elevation: 1,
// //   },

// //   segmentText: {
// //     fontSize: 13,
// //     fontWeight: "600",
// //     color: "#64748B",
// //   },

// //   segmentTextActive: {
// //     color: PRIMARY_COLOR,
// //   },

// //   // DURATION
// //   durationSection: {
// //     marginBottom: 16,
// //   },

// //   textInputWrapper: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     borderWidth: 1,
// //     borderColor: "#CBD5E1",
// //     borderRadius: 10,
// //     paddingHorizontal: 12,
// //     height: 44,
// //   },

// //   modalTextInput: {
// //     flex: 1,
// //     fontSize: 14,
// //     color: "#0F172A",
// //   },

// //   unitChipContainer: {
// //     flexDirection: "row",
// //     justifyContent: "space-between",
// //   },

// //   unitChip: {
// //     flex: 1,
// //     paddingVertical: 10,
// //     alignItems: "center",
// //     borderRadius: 8,
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //     backgroundColor: "#F8FAFC",
// //     marginHorizontal: 3,
// //   },

// //   unitChipSelected: {
// //     borderColor: PRIMARY_COLOR,
// //     backgroundColor: "#EFF6FF",
// //   },

// //   unitChipText: {
// //     fontSize: 12,
// //     fontWeight: "600",
// //     color: "#64748B",
// //   },

// //   unitChipTextSelected: {
// //     color: PRIMARY_COLOR,
// //   },

// //   // MODAL ACTIONS
// //   modalActions: {
// //     marginTop: 8,
// //   },

// //   submitButton: {
// //     backgroundColor: PRIMARY_COLOR,
// //     borderRadius: 10,
// //     minHeight: 46,
// //     paddingHorizontal: 12,
// //     flexDirection: "row",
// //     alignItems: "center",
// //     justifyContent: "center",
// //   },

// //   submitButtonText: {
// //     color: "#FFFFFF",
// //     fontSize: 14,
// //     fontWeight: "600",
// //   },

// //   disabledButton: {
// //     opacity: 0.6,
// //   },

// //   cancelButton: {
// //     height: 40,
// //     alignItems: "center",
// //     justifyContent: "center",
// //     marginTop: 6,
// //   },

// //   cancelButtonText: {
// //     color: "#64748B",
// //     fontSize: 14,
// //     fontWeight: "600",
// //   },
// // });

// // export default StudentFindTutorNonVisiting;



























































// // // import React, { useEffect, useRef, useState } from "react";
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

// // // const PRIMARY_COLOR = colors?.primary || "#249688";

// // // const DURATION_UNITS = ["Days", "Weeks", "Months"];

// // // // Backend accepts: institute | feedback | grade | fee
// // // const SORT_OPTIONS = [
// // //   { key: "institute", label: "Institute" },
// // //   { key: "feedback", label: "Feedback" },
// // //   { key: "grade", label: "Grade" },
// // //   { key: "fee", label: "Payment" },
// // // ];

// // // const DEFAULT_EMPTY_MESSAGE =
// // //   "No approved Non-Visiting tutors have an available common slot and LT room for this course.";

// // // // ======================================================
// // // // HELPERS
// // // // ======================================================

// // // const toNumber = (value, fallback = 0) => {
// // //   const n = Number(value);
// // //   return Number.isFinite(n) ? n : fallback;
// // // };

// // // const parseBoolean = (value) => {
// // //   if (value === true || value === 1) return true;
// // //   if (value === false || value === 0) return false;
// // //   if (typeof value === "string") {
// // //     const v = value.trim().toLowerCase();
// // //     if (v === "true" || v === "1" || v === "yes") return true;
// // //     if (v === "false" || v === "0" || v === "no") return false;
// // //   }
// // //   return null; // unknown / not provided
// // // };

// // // const StudentFindTutorNonVisiting = ({ navigation, route }) => {
// // //   const { courseId, courseName, planType, planWeeks, planClassesPerWeek } = route.params || {};

// // //   // ======================================================
// // //   // STATE
// // //   // ======================================================

// // //   const [tutorsData, setTutorsData] = useState([]);
// // //   const [loading, setLoading] = useState(true);
// // //   const [search, setSearch] = useState("");
// // //   const [sortBy, setSortBy] = useState("feedback");
// // //   const [emptyMessage, setEmptyMessage] = useState("");

// // //   const [selectedTutors, setSelectedTutors] = useState([]);
// // //   const [selectedRequestDay, setSelectedRequestDay] = useState("");
// // //   const [selectedRequestTime, setSelectedRequestTime] = useState("");

// // //   const [requestModal, setRequestModal] = useState(false);
// // //   const [learningMode, setLearningMode] = useState("FullTime");
// // //   const [learningDuration, setLearningDuration] = useState("");
// // //   const [learningDurationUnit, setLearningDurationUnit] = useState("Weeks");

// // //   // Number of weekly slots each tutor must be selected
// // //   // for (1 / 2 / 4 according to the enrolled course
// // //   // plan). Initialized from the previous screen and
// // //   // refreshed from the search API response.
// // //   const [requiredSlots, setRequiredSlots] = useState(
// // //     Number(planClassesPerWeek) > 0 ? Number(planClassesPerWeek) : 1
// // //   );

// // //   const [planTypeState, setPlanTypeState] = useState(planType || "Normal");

// // //   // =====================================
// // //   // ACCELERATED COURSE PLAN
// // //   // =====================================
// // //   const [requestLoading, setRequestLoading] = useState(false);

// // //   // Prevents an older response from overwriting a newer one
// // //   const fetchIdRef = useRef(0);

// // //   // ======================================================
// // //   // FETCH TUTORS
// // //   // ======================================================

// // //   useEffect(() => {
// // //     fetchTutors(sortBy);
// // //     // eslint-disable-next-line react-hooks/exhaustive-deps
// // //   }, [sortBy]);

// // //   const fetchTutors = async (selectedSort = "feedback") => {
// // //     const myFetchId = ++fetchIdRef.current;
// // //     const isLatest = () => myFetchId === fetchIdRef.current;

// // //     try {
// // //       setLoading(true);

// // //       if (!courseId) {
// // //         Alert.alert("Error", "Course information is missing.");
// // //         navigation.goBack();
// // //         return;
// // //       }

// // //       const token = await AsyncStorage.getItem("token");

// // //       if (!token) {
// // //         Alert.alert(
// // //           "Authentication Error",
// // //           "Your login session has expired. Please login again."
// // //         );
// // //         setTutorsData([]);
// // //         return;
// // //       }

// // //       // Backend only needs courseId + sortBy
// // //       const url =
// // //         `${BASE_URL}/Student/search-non-visiting-tutors` +
// // //         `?courseId=${encodeURIComponent(courseId)}` +
// // //         `&sortBy=${encodeURIComponent(selectedSort)}`;

// // //       console.log("SEARCH NON-VISITING TUTORS:", url);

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
// // //       } catch (error) {
// // //         console.log("JSON PARSE ERROR:", error);
// // //         data = { message: responseText || "Invalid server response." };
// // //       }

// // //       console.log("NON-VISITING SEARCH STATUS:", response.status);

// // //       // Ignore outdated responses
// // //       if (!isLatest()) {
// // //         return;
// // //       }

// // //       // ---------------- SUCCESS ----------------
// // //       if (response.ok) {
// // //         setTutorsData(Array.isArray(data?.tutors) ? data.tutors : []);

// // //         // Plan requirement returned by the backend
// // //         // (authoritative source of truth).

// // //         if (Number(data?.required_slots_per_week) > 0) {
// // //           setRequiredSlots(Number(data.required_slots_per_week));
// // //         }

// // //         if (data?.plan_type) {
// // //           setPlanTypeState(data.plan_type);
// // //         }

// // //         setEmptyMessage("");
// // //         return;
// // //       }

// // //       // ---------------- ERRORS ----------------
// // //       setTutorsData([]);

// // //       // 401: student / token problem
// // //       if (response.status === 401) {
// // //         setEmptyMessage("");
// // //         Alert.alert(
// // //           "Authentication Error",
// // //           data?.message || "Your login session has expired. Please login again."
// // //         );
// // //         return;
// // //       }

// // //       // 404: course not found, student has no schedules,
// // //       // or no tutor / LT room available. Show inside the empty state.
// // //       if (response.status === 404) {
// // //         setEmptyMessage(data?.message || DEFAULT_EMPTY_MESSAGE);
// // //         return;
// // //       }

// // //       // Anything else (500 etc.)
// // //       setEmptyMessage(
// // //         data?.message || "Unable to load available tutors right now."
// // //       );

// // //       Alert.alert("Error", data?.message || "Unable to load available tutors.");
// // //     } catch (error) {
// // //       console.log("FETCH NON-VISITING TUTORS ERROR:", error);

// // //       if (isLatest()) {
// // //         setTutorsData([]);
// // //         setEmptyMessage("Unable to connect to the server.");
// // //         Alert.alert("Error", "Unable to load available tutors.");
// // //       }
// // //     } finally {
// // //       if (isLatest()) {
// // //         setLoading(false);
// // //       }
// // //     }
// // //   };

// // //   // ======================================================
// // //   // SMALL GETTERS
// // //   // ======================================================

// // //   const getInstitute = (item) => item?.institute || "Institute unavailable";
// // //   const getGrade = (item) => item?.grade || "N/A";
// // //   const getHourlyRate = (item) => toNumber(item?.hourly_rate, 0);
// // //   const getRating = (item) => toNumber(item?.average_rating, 0);
// // //   const getReviewCount = (item) => toNumber(item?.total_reviews, 0);
// // //   const getRoomCapacity = (item) => toNumber(item?.lt_room_capacity, 0);
// // //   const getBookedCount = (item) => toNumber(item?.lt_booked_count, 0);
// // //   const getRemainingCapacity = (item) =>
// // //     toNumber(item?.lt_remaining_capacity, 0);

// // //   // ======================================================
// // //   // SELECTION HELPERS
// // //   // ======================================================

// // //   // Tutor selected at all (any slot)
// // //   const isTutorSelected = (tutorId) =>
// // //     selectedTutors.some((t) => Number(t?.tutor_id) === Number(tutorId));

// // //   // All slots currently selected for one tutor
// // //   const getTutorSelectedSlots = (tutorId) => {
// // //     const tutor = selectedTutors.find(
// // //       (t) => Number(t?.tutor_id) === Number(tutorId)
// // //     );

// // //     return tutor?.slots || [];
// // //   };

// // //   // Exact tutor + day + time selected (used for card highlight)
// // //   const isSlotSelected = (item) =>
// // //     selectedTutors.some(
// // //       (t) =>
// // //         Number(t?.tutor_id) === Number(item?.tutor_id) &&
// // //         String(t?.day || "").trim() === String(item?.day || "").trim() &&
// // //         String(t?.time || "").trim() === String(item?.time || "").trim()
// // //     );

// // //   const clearSelectedTutors = () => {
// // //     if (requestLoading) return;
// // //     setSelectedTutors([]);
// // //     setSelectedRequestDay("");
// // //     setSelectedRequestTime("");
// // //   };

// // //   // Removes a tutor and ALL their selected slots
// // //   // (used by the request modal's remove button).
// // //   const removeTutorCompletely = (tutorId) => {
// // //     if (requestLoading) return;

// // //     const remaining = selectedTutors.filter(
// // //       (t) => Number(t?.tutor_id) !== Number(tutorId)
// // //     );

// // //     setSelectedTutors(remaining);

// // //     const firstRemaining = remaining[0]?.slots?.[0];

// // //     setSelectedRequestDay(firstRemaining?.day || "");
// // //     setSelectedRequestTime(firstRemaining?.time || "");
// // //   };

// // //   const toggleTutorSelection = (item) => {
// // //     const tutorId = Number(item?.tutor_id);

// // //     if (!tutorId) {
// // //       Alert.alert("Error", "Invalid tutor selected.");
// // //       return;
// // //     }

// // //     // ---------------- VALIDATE SLOT ----------------
// // //     if (item?.is_available !== true) {
// // //       Alert.alert(
// // //         "Tutor Unavailable",
// // //         item?.availability_message || "This tutor slot is not available."
// // //       );
// // //       return;
// // //     }

// // //     const itemDay = String(item?.day || "").trim();
// // //     const itemTime = String(item?.time || "").trim();

// // //     if (!itemDay || !itemTime) {
// // //       Alert.alert(
// // //         "Invalid Slot",
// // //         "This tutor does not have a valid available day and time."
// // //       );
// // //       return;
// // //     }

// // //     const alreadySelected = isTutorSelected(tutorId);

// // //     // ---------------- REMOVE ONE SLOT ----------------
// // //     if (alreadySelected && isSlotSelected(item)) {
// // //       const remaining = selectedTutors
// // //         .map((t) =>
// // //           Number(t?.tutor_id) === tutorId
// // //             ? {
// // //                 ...t,
// // //                 slots: (t.slots || []).filter(
// // //                   (slot) =>
// // //                     String(slot.day || "").trim() !== itemDay ||
// // //                     String(slot.time || "").trim() !== itemTime
// // //                 ),
// // //               }
// // //             : t
// // //         )
// // //         .filter((t) => (t.slots || []).length > 0);

// // //       setSelectedTutors(remaining);

// // //       const firstRemaining = remaining[0]?.slots?.[0];

// // //       setSelectedRequestDay(firstRemaining?.day || "");
// // //       setSelectedRequestTime(firstRemaining?.time || "");

// // //       if (remaining.length === 0) {
// // //         setRequestModal(false);
// // //       }

// // //       return;
// // //     }

// // //     // ---------------- ADD ANOTHER SLOT (PLAN LIMIT) ----------------
// // //     if (alreadySelected) {
// // //       const currentSlots = getTutorSelectedSlots(tutorId);

// // //       if (currentSlots.length >= requiredSlots) {
// // //         Alert.alert(
// // //           "Plan Limit Reached",
// // //           `Your plan allows exactly ${requiredSlots} slot(s) per week for this tutor. Remove a selected slot first to choose a different one.`
// // //         );
// // //         return;
// // //       }

// // //       setSelectedTutors((previous) =>
// // //         previous.map((t) =>
// // //           Number(t?.tutor_id) === tutorId
// // //             ? {
// // //                 ...t,
// // //                 slots: [
// // //                   ...(t.slots || []),
// // //                   { day: itemDay, time: itemTime },
// // //                 ],
// // //               }
// // //             : t
// // //         )
// // //       );

// // //       return;
// // //     }

// // //     // ---------------- ADD ----------------
// // //     const tutorObject = {
// // //       tutor_id: tutorId,
// // //       tutor_name: item?.tutor_name || "Tutor",
// // //       location: item?.location || "",
// // //       qualification: item?.qualification || "",
// // //       experience: item?.experience ?? "",
// // //       teaching_mode: item?.teaching_mode || "Non-Visiting",
// // //       course_id: item?.course_id ?? Number(courseId),
// // //       institute: item?.institute || "",
// // //       grade: item?.grade || "",
// // //       lab_completed: item?.lab_completed ?? null,
// // //       previous_teachers: Array.isArray(item?.previous_teachers)
// // //         ? item.previous_teachers
// // //         : [],
// // //       programming_languages: Array.isArray(item?.programming_languages)
// // //         ? item.programming_languages
// // //         : [],
// // //       hourly_rate: item?.hourly_rate ?? 0,
// // //       average_rating: item?.average_rating ?? 0,
// // //       total_reviews: item?.total_reviews ?? 0,
// // //       lt_room_id: item?.lt_room_id ?? null,
// // //       lt_room_name: item?.lt_room_name || "",
// // //       lt_room_capacity: item?.lt_room_capacity ?? 0,
// // //       lt_booked_count: item?.lt_booked_count ?? 0,
// // //       lt_remaining_capacity: item?.lt_remaining_capacity ?? 0,

// // //       // ALL weekly slots selected for this tutor.
// // //       // More slots are added by tapping other slot cards.
// // //       slots: [{ day: itemDay, time: itemTime }],

// // //       day: itemDay,
// // //       time: itemTime,
// // //       is_available: true,
// // //       availability_message: item?.availability_message || "Available",
// // //     };

// // //     setSelectedTutors((previous) => [...previous, tutorObject]);
// // //     setSelectedRequestDay(itemDay);
// // //     setSelectedRequestTime(itemTime);
// // //   };

// // //   // ======================================================
// // //   // MODAL HELPERS
// // //   // ======================================================


// // //   const resetLearningFields = () => {
// // //     setLearningMode("FullTime");
// // //     setLearningDuration("");
// // //     setLearningDurationUnit("Weeks");

// // //   };

// // //   const openRequestModal = () => {
// // //     if (selectedTutors.length === 0) {
// // //       Alert.alert("Select Tutor", "Please select at least one tutor.");
// // //       return;
// // //     }

// // //     const invalidTutor = selectedTutors.find(
// // //       (tutor) =>
// // //         !tutor?.tutor_id ||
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
// // //         "Missing Slots",
// // //         `Your plan requires exactly ${requiredSlots} slot(s) per week for ${invalidTutor?.tutor_name || "each tutor"}. Currently selected: ${(invalidTutor?.slots || []).length}.`
// // //       );
// // //       return;
// // //     }

// // //     resetLearningFields();
// // //     setRequestModal(true);
// // //   };

// // //   const closeRequestModal = () => {
// // //     if (requestLoading) return;

// // //     setRequestModal(false);
// // //     resetLearningFields();
// // //   };

// // //   // ======================================================
// // //   // SEND REQUEST
// // //   // ======================================================

  
// // // const sendRequest = async () => {
// // //   if (requestLoading) return;

// // //   try {
// // //     // =====================================
// // //     // STEP 1: BASIC VALIDATION
// // //     // =====================================

// // //     if (!selectedTutors.length) {
// // //       Alert.alert("Validation Error", "Please select at least one tutor.");
// // //       return;
// // //     }

// // //     if (!courseId) {
// // //       Alert.alert("Validation Error", "Course is not selected.");
// // //       return;
// // //     }

// // //     if (!selectedRequestDay || !selectedRequestTime) {
// // //       Alert.alert("Validation Error", "Please select a valid day and time.");
// // //       return;
// // //     }

// // //     // Each tutor must carry exactly the number of
// // //     // weekly slots required by the enrolled plan.

// // //     const invalidSlotTutor = selectedTutors.find(
// // //       (tutor) =>
// // //         !Array.isArray(tutor.slots) ||
// // //         tutor.slots.length !== requiredSlots ||
// // //         tutor.slots.some(
// // //           (slot) =>
// // //             !String(slot?.day || "").trim() ||
// // //             !String(slot?.time || "").trim()
// // //         )
// // //     );

// // //     if (invalidSlotTutor) {
// // //       Alert.alert(
// // //         "Validation Error",
// // //         `Exactly ${requiredSlots} slot(s) per week are required for ${invalidSlotTutor?.tutor_name || "a selected tutor"}.`
// // //       );
// // //       return;
// // //     }

// // //     if (!learningMode) {
// // //       Alert.alert("Validation Error", "Learning mode is required.");
// // //       return;
// // //     }

// // //     // =====================================
// // //     // STEP 2: LEARNING MODE VALIDATION
// // //     // =====================================

// // //     let durationValue = null;
// // //     let durationUnitValue = null;

// // //     if (learningMode === "SpecificTime") {
// // //       const duration = Number(learningDuration);

// // //       if (
// // //         !String(learningDuration).trim() ||
// // //         !Number.isFinite(duration) ||
// // //         duration <= 0
// // //       ) {
// // //         Alert.alert(
// // //           "Validation Error",
// // //           "Please enter a valid learning duration."
// // //         );
// // //         return;
// // //       }

// // //       if (!DURATION_UNITS.includes(learningDurationUnit)) {
// // //         Alert.alert("Validation Error", "Please select a valid duration unit.");
// // //         return;
// // //       }

// // //       durationValue = duration;
// // //       durationUnitValue = learningDurationUnit;
// // //     }

// // //     // =====================================
// // //     // STEP 3: VALIDATE TUTOR IDS
// // //     // =====================================

// // //     const tutorIds = [
// // //       ...new Set(
// // //         selectedTutors
// // //           .map((tutor) => Number(tutor.tutor_id))
// // //           .filter((id) => Number.isInteger(id) && id > 0)
// // //       ),
// // //     ];

// // //     if (!tutorIds.length) {
// // //       Alert.alert("Validation Error", "No valid tutor was selected.");
// // //       return;
// // //     }

// // //     // The backend uses the plan saved at course enrollment.

// // //     // =====================================
// // //     // STEP 5: CREATE BACKEND REQUEST BODY
// // //     // =====================================

// // //     const requestBody = {
// // //       course_id: Number(courseId),
// // //       tutor_requests: selectedTutors.map((tutor) => ({
// // //         tutor_id: Number(tutor.tutor_id),

// // //         // Primary slot = first selected slot
// // //         day: String(tutor.slots[0].day).trim(),
// // //         time: String(tutor.slots[0].time).trim(),

// // //         // ALL weekly slots selected for this tutor
// // //         slots: (tutor.slots || []).map((slot) => ({
// // //           day: String(slot.day).trim(),
// // //           time: String(slot.time).trim(),
// // //         })),
// // //       })),

// // //       learning_mode: learningMode,

// // //       learning_duration: durationValue,

// // //       learning_duration_unit: durationUnitValue,

// // //     };

// // //     console.log(
// // //       "CREATE TUTOR REQUEST BODY:",
// // //       JSON.stringify(requestBody, null, 2)
// // //     );

// // //     // =====================================
// // //     // STEP 6: AUTHENTICATION
// // //     // =====================================

// // //     const token = await AsyncStorage.getItem("token");

// // //     if (!token) {
// // //       Alert.alert(
// // //         "Authentication Error",
// // //         "Your login session has expired. Please login again."
// // //       );
// // //       return;
// // //     }

// // //     // =====================================
// // //     // STEP 7: SEND REQUEST
// // //     // =====================================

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
// // //       data = responseText ? JSON.parse(responseText) : {};
// // //     } catch (error) {
// // //       data = {
// // //         message: responseText || "Invalid server response.",
// // //       };
// // //     }

// // //     console.log("CREATE REQUEST STATUS:", response.status);
// // //     console.log("CREATE REQUEST RESPONSE:", data);

// // //     // =====================================
// // //     // STEP 8: SUCCESS RESPONSE
// // //     // =====================================

// // //     if (response.ok && data?.success !== false) {
// // //       const totalTutors = data?.total_tutors ?? tutorIds.length;

// // //       setRequestModal(false);

// // //       setSelectedTutors([]);
// // //       setSelectedRequestDay("");
// // //       setSelectedRequestTime("");

// // //       resetLearningFields();

// // //       let successMessage =
// // //         data?.message || "Tutor request created successfully.";

// // //       successMessage += `\n\nRequest Group ID: ${
// // //         data?.request_group_id ?? "N/A"
// // //       }`;

// // //       successMessage += `\nRequest ID: ${
// // //         data?.request_id ?? "N/A"
// // //       }`;

// // //       successMessage += `\n\nTotal Tutors: ${totalTutors}`;

// // //       successMessage += `\n\nCourse Plan: ${
// // //         data?.plan_type || planType
// // //       }`;

// // //       successMessage += `\nOriginal Duration: ${
// // //         data?.original_duration_weeks ?? "N/A"
// // //       } weeks`;

// // //       successMessage += `\nOriginal Classes Per Week: ${
// // //         data?.original_classes_per_week ?? "N/A"
// // //       }`;

// // //       successMessage += `\nRequested Duration: ${
// // //         data?.requested_duration_weeks ?? "N/A"
// // //       } weeks`;

// // //       successMessage += `\nRequested Classes Per Week: ${
// // //         data?.requested_classes_per_week ?? "N/A"
// // //       }`;

// // //       successMessage += `\nTotal Classes: ${
// // //         data?.total_classes ?? "N/A"
// // //       }`;

// // //       successMessage += `\n\nStart Date: ${
// // //         data?.start_date ?? "N/A"
// // //       }`;

// // //       if (data?.current_tutor_id) {
// // //         successMessage += `\n\nFirst Tutor ID: ${data.current_tutor_id}`;
// // //       }

// // //       if (data?.response_deadline) {
// // //         successMessage += "\nFirst tutor has 2 minutes to accept.";
// // //       }

// // //       Alert.alert(
// // //         "Request Sent Successfully",
// // //         successMessage,
// // //         [
// // //           {
// // //             text: "OK",
// // //             onPress: () => {
// // //               fetchTutors(sortBy);
// // //             },
// // //           },
// // //         ]
// // //       );

// // //       return;
// // //     }

// // //     // =====================================
// // //     // STEP 9: BACKEND VALIDATION ERRORS
// // //     // =====================================

// // //     const serverMessage =
// // //       data?.message ||
// // //       data?.error ||
// // //       data?.title ||
// // //       data?.detail ||
// // //       `Server returned HTTP ${response.status}.`;

// // //     let additionalMessage = "";

// // //     if (data?.request_group_id) {
// // //       additionalMessage +=
// // //         `\n\nRequest Group ID: ${data.request_group_id}`;
// // //     }

// // //     if (data?.original_total_classes != null) {
// // //       additionalMessage +=
// // //         `\n\nOriginal Total Classes: ${data.original_total_classes}`;
// // //     }

// // //     if (data?.requested_total_classes != null) {
// // //       additionalMessage +=
// // //         `\nRequested Total Classes: ${data.requested_total_classes}`;
// // //     }

// // //     if (
// // //       Array.isArray(data?.missing_tutor_ids) &&
// // //       data.missing_tutor_ids.length > 0
// // //     ) {
// // //       additionalMessage +=
// // //         `\n\nMissing Tutor IDs: ${data.missing_tutor_ids.join(", ")}`;
// // //     }

// // //     if (data?.error) {
// // //       additionalMessage += `\n\nDetails: ${data.error}`;
// // //     }

// // //     Alert.alert(
// // //       `Request Failed (${response.status})`,
// // //       `${serverMessage}${additionalMessage}`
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


// // //   // ======================================================
// // //   // FLATTEN BACKEND RESPONSE
// // //   //
// // //   // Backend: one object per tutor with common_slots[].
// // //   // Backend already keeps only tutors having at least one
// // //   // available slot, but it can also return non-available
// // //   // slots (reschedule/preschedule), so only is_available
// // //   // slots are shown. Backend sort order is preserved.
// // //   // ======================================================

// // //   const flattenedTutors = tutorsData.flatMap((tutor) => {
// // //     const slots = Array.isArray(tutor?.common_slots) ? tutor.common_slots : [];

// // //     return slots
// // //       .filter(
// // //         (slot) =>
// // //           slot?.is_available === true &&
// // //           String(slot?.day || "").trim() !== "" &&
// // //           String(slot?.time || "").trim() !== ""
// // //       )
// // //       .map((slot, index) => {
// // //         const day = String(slot.day).trim();
// // //         const time = String(slot.time).trim();

// // //         return {
// // //           id: `${tutor.tutor_id}-${day}-${time}-${
// // //             slot.lt_room_id ?? "room"
// // //           }-${index}`,

// // //           // TUTOR
// // //           tutor_id: tutor?.tutor_id,
// // //           tutor_name: tutor?.tutor_name || "Tutor",
// // //           location: tutor?.location || "",
// // //           qualification: tutor?.qualification || "",
// // //           experience: tutor?.experience ?? "",
// // //           teaching_mode: tutor?.teaching_mode || "Non-Visiting",

// // //           // COURSE
// // //           course_id: tutor?.course_id ?? Number(courseId),
// // //           institute: tutor?.institute || "",
// // //           grade: tutor?.grade || "",
// // //           lab_completed: tutor?.lab_completed ?? null,
// // //           previous_teachers: Array.isArray(tutor?.previous_teachers)
// // //             ? tutor.previous_teachers
// // //             : [],
// // //           programming_languages: Array.isArray(tutor?.programming_languages)
// // //             ? tutor.programming_languages
// // //             : [],

// // //           // PAYMENT / FEEDBACK
// // //           hourly_rate: tutor?.hourly_rate ?? 0,
// // //           average_rating: tutor?.average_rating ?? 0,
// // //           total_reviews: tutor?.total_reviews ?? 0,

// // //           // SLOT
// // //           day,
// // //           time,
// // //           is_available: true,
// // //           availability_message: slot?.availability_message || "Available",

// // //           // LT ROOM
// // //           lt_room_id: slot?.lt_room_id ?? null,
// // //           lt_room_name: slot?.lt_room_name || "LT Room",
// // //           lt_room_capacity: slot?.lt_room_capacity ?? 0,
// // //           lt_booked_count: slot?.lt_booked_count ?? 0,
// // //           lt_remaining_capacity: slot?.lt_remaining_capacity ?? 0,
// // //         };
// // //       });
// // //   });

// // //   // ======================================================
// // //   // SEARCH FILTER
// // //   // Supports tutor name, previous teacher name,
// // //   // institute, qualification, programming language,
// // //   // previous teacher institute and study year.
// // //   // ======================================================

// // //   const searchText = String(search || "").trim().toLowerCase();

// // //   const filteredTutors = flattenedTutors.filter((item) => {
// // //     if (!searchText) return true;

// // //     const tutorName = String(item?.tutor_name || "").toLowerCase();
// // //     const institute = String(item?.institute || "").toLowerCase();
// // //     const qualification = String(item?.qualification || "").toLowerCase();

// // //     const languages = (
// // //       Array.isArray(item?.programming_languages)
// // //         ? item.programming_languages
// // //         : []
// // //     )
// // //       .map((language) => String(language?.language_name || "").toLowerCase())
// // //       .join(" ");

// // //     const previousTeachers = Array.isArray(item?.previous_teachers)
// // //       ? item.previous_teachers
// // //       : [];

// // //     const previousTeacherMatches = previousTeachers.some((teacher) => {
// // //       const teacherName = String(teacher?.teacher_name || "").toLowerCase();
// // //       const teacherInstitute = String(teacher?.institute || "").toLowerCase();
// // //       const studyYear = String(teacher?.study_year || "").toLowerCase();
// // //       const description = String(teacher?.description || "").toLowerCase();

// // //       return (
// // //         teacherName.includes(searchText) ||
// // //         teacherInstitute.includes(searchText) ||
// // //         studyYear.includes(searchText) ||
// // //         description.includes(searchText)
// // //       );
// // //     });

// // //     return (
// // //       tutorName.includes(searchText) ||
// // //       institute.includes(searchText) ||
// // //       qualification.includes(searchText) ||
// // //       languages.includes(searchText) ||
// // //       previousTeacherMatches
// // //     );
// // //   });

// // //   // ======================================================
// // //   // SORT BUTTON
// // //   // ======================================================

// // //   const renderSortButton = (option) => {
// // //     const active = sortBy === option.key;

// // //     return (
// // //       <TouchableOpacity
// // //         key={option.key}
// // //         activeOpacity={0.8}
// // //         style={[styles.sortButton, active && styles.sortButtonActive]}
// // //         onPress={() => {
// // //           if (sortBy === option.key) return;
// // //           setSortBy(option.key);
// // //         }}
// // //       >
// // //         <Text
// // //           style={[styles.sortButtonText, active && styles.sortButtonTextActive]}
// // //         >
// // //           {option.label}
// // //         </Text>
// // //       </TouchableOpacity>
// // //     );
// // //   };

// // //   // ======================================================
// // //   // RENDER TUTOR
// // //   // ======================================================

// // //   const renderTutor = ({ item }) => {
// // //     const selected = isSlotSelected(item);

// // //     const tutorSelected = isTutorSelected(item?.tutor_id);

// // //     const tutorSelectedSlots = getTutorSelectedSlots(item?.tutor_id);

// // //     const rating = getRating(item);
// // //     const reviews = getReviewCount(item);
// // //     const institute = getInstitute(item);
// // //     const grade = getGrade(item);
// // //     const hourlyRate = getHourlyRate(item);
// // //     const roomCapacity = getRoomCapacity(item);
// // //     const bookedCount = getBookedCount(item);
// // //     const remainingCapacity = getRemainingCapacity(item);

// // //     const labCompleted = parseBoolean(item?.lab_completed);
// // //     const languages = Array.isArray(item?.programming_languages)
// // //       ? item.programming_languages
// // //       : [];
// // //     const previousTeachers = Array.isArray(item?.previous_teachers)
// // //       ? item.previous_teachers
// // //       : [];

// // //     return (
// // //       <View style={[styles.card, selected && styles.cardSelected]}>
// // //         {/* HEADER */}
// // //         <View style={styles.cardHeader}>
// // //           <View style={styles.avatarContainer}>
// // //             <Text style={styles.avatarText}>
// // //               {item?.tutor_name ? item.tutor_name.charAt(0).toUpperCase() : "T"}
// // //             </Text>
// // //           </View>

// // //           <View style={styles.headerInfo}>
// // //             <Text style={styles.tutorName} numberOfLines={1}>
// // //               {item?.tutor_name || "Tutor"}
// // //             </Text>

// // //             <View style={styles.ratingRow}>
// // //               <Icon name="star" size={16} color="#F59E0B" />
// // //               <Text style={styles.ratingVal}>{rating.toFixed(1)}</Text>
// // //               <Text style={styles.reviewCount}>({reviews} reviews)</Text>
// // //             </View>
// // //           </View>

// // //           <View style={[styles.checkbox, selected && styles.checkboxSelected]}>
// // //             {selected && <Icon name="check" size={18} color="#FFFFFF" />}
// // //           </View>
// // //         </View>

// // //         {/* INSTITUTE / GRADE */}
// // //         <View style={styles.tutorInfoRow}>
// // //           <View style={styles.infoItem}>
// // //             <Icon name="school" size={15} color="#64748B" />
// // //             <Text style={styles.infoText} numberOfLines={1}>
// // //               {institute}
// // //             </Text>
// // //           </View>

// // //           <View style={styles.infoItem}>
// // //             <Icon name="grade" size={15} color="#64748B" />
// // //             <Text style={styles.infoText}>Grade: {grade}</Text>
// // //           </View>
// // //         </View>

// // //         {/* QUALIFICATION / EXPERIENCE */}
// // //         <View style={styles.tutorInfoRow}>
// // //           <View style={styles.infoItem}>
// // //             <Icon name="workspace-premium" size={15} color="#64748B" />
// // //             <Text style={styles.infoText} numberOfLines={1}>
// // //               {item?.qualification || "Qualification unavailable"}
// // //             </Text>
// // //           </View>

// // //           <View style={styles.infoItem}>
// // //             <Icon name="work" size={15} color="#64748B" />
// // //             <Text style={styles.infoText} numberOfLines={1}>
// // //               {item?.experience !== "" && item?.experience != null
// // //                 ? `${item.experience} years`
// // //                 : "Experience N/A"}
// // //             </Text>
// // //           </View>
// // //         </View>

// // //         {/* LAB COMPLETED */}
// // //         {labCompleted !== null && (
// // //           <View style={styles.labRow}>
// // //             <Icon
// // //               name={labCompleted ? "check-circle" : "cancel"}
// // //               size={16}
// // //               color={labCompleted ? "#16A34A" : "#94A3B8"}
// // //             />
// // //             <Text
// // //               style={[
// // //                 styles.labText,
// // //                 { color: labCompleted ? "#15803D" : "#64748B" },
// // //               ]}
// // //             >
// // //               {labCompleted ? "Lab completed" : "Lab not completed"}
// // //             </Text>
// // //           </View>
// // //         )}

// // //         {/* PROGRAMMING LANGUAGES */}
// // //         {languages.length > 0 && (
// // //           <View style={styles.chipsSection}>
// // //             <Text style={styles.chipsLabel}>Programming Languages</Text>
// // //             <View style={styles.chipsWrap}>
// // //               {languages.map((lang, index) => (
// // //                 <View
// // //                   key={`${lang?.language_id ?? index}-${index}`}
// // //                   style={styles.languageChip}
// // //                 >
// // //                   <Text style={styles.languageChipText}>
// // //                     {lang?.language_name || "Language"}
// // //                   </Text>
// // //                 </View>
// // //               ))}
// // //             </View>
// // //           </View>
// // //         )}

// // //         {/* PREVIOUS TEACHERS */}
// // //         {previousTeachers.length > 0 && (
// // //           <View style={styles.chipsSection}>
// // //             <Text style={styles.chipsLabel}>Previous Teachers</Text>
// // //             {previousTeachers.slice(0, 3).map((teacher, index) => (
// // //               <View
// // //                 key={`${teacher?.previous_teacher_id ?? index}-${index}`}
// // //                 style={styles.previousTeacherRow}
// // //               >
// // //                 <Icon name="person-outline" size={14} color="#64748B" />
// // //                 <Text style={styles.previousTeacherText} numberOfLines={1}>
// // //                   {teacher?.teacher_name || "Teacher"}
// // //                   {teacher?.institute ? ` • ${teacher.institute}` : ""}
// // //                   {teacher?.study_year ? ` • ${teacher.study_year}` : ""}
// // //                 </Text>
// // //               </View>
// // //             ))}
// // //             {previousTeachers.length > 3 && (
// // //               <Text style={styles.moreText}>
// // //                 +{previousTeachers.length - 3} more
// // //               </Text>
// // //             )}
// // //           </View>
// // //         )}

// // //         {/* PAYMENT */}
// // //         <View style={styles.feeRow}>
// // //           <Icon name="payments" size={17} color={PRIMARY_COLOR} />
// // //           <Text style={styles.feeText}>Rs. {hourlyRate} / hour</Text>
// // //         </View>

// // //         {/* LOCATION */}
// // //         <View style={styles.locationContainer}>
// // //           <View style={styles.metaRow}>
// // //             <Icon name="place" size={17} color="#64748B" />
// // //             <Text style={styles.metaText} numberOfLines={2}>
// // //               {item?.location || "Tutor location unavailable"}
// // //             </Text>
// // //           </View>

// // //           <View style={styles.modeBadge}>
// // //             <Icon name="home" size={14} color={PRIMARY_COLOR} />
// // //             <Text style={styles.modeBadgeText}>Non-Visiting</Text>
// // //           </View>
// // //         </View>

// // //         {/* LT ROOM */}
// // //         <View style={styles.ltRoomCard}>
// // //           <View style={styles.ltRoomHeader}>
// // //             <View style={styles.ltRoomTitleRow}>
// // //               <Icon name="meeting-room" size={18} color={PRIMARY_COLOR} />
// // //               <Text style={styles.ltRoomTitle}>
// // //                 {item?.lt_room_name || "LT Room"}
// // //               </Text>
// // //             </View>

// // //             <View style={styles.ltAvailableBadge}>
// // //               <View style={styles.ltAvailableDot} />
// // //               <Text style={styles.ltAvailableText}>Available</Text>
// // //             </View>
// // //           </View>

// // //           <View style={styles.ltRoomStats}>
// // //             <View style={styles.ltRoomStat}>
// // //               <Icon name="groups" size={16} color="#64748B" />
// // //               <Text style={styles.ltRoomStatText}>
// // //                 Capacity: {roomCapacity}
// // //               </Text>
// // //             </View>

// // //             <View style={styles.ltRoomStat}>
// // //               <Icon name="person" size={16} color="#64748B" />
// // //               <Text style={styles.ltRoomStatText}>Booked: {bookedCount}</Text>
// // //             </View>

// // //             <View style={styles.ltRoomStat}>
// // //               <Icon name="event-seat" size={16} color={PRIMARY_COLOR} />
// // //               <Text style={styles.ltRoomRemainingText}>
// // //                 Remaining: {remainingCapacity}
// // //               </Text>
// // //             </View>
// // //           </View>
// // //         </View>

// // //         {/* PLAN PROGRESS */}
// // //         {tutorSelected && (
// // //           <View style={styles.planProgressRow}>
// // //             <Icon name="event-available" size={16} color={PRIMARY_COLOR} />
// // //             <Text style={styles.planProgressText}>
// // //               Selected slots: {tutorSelectedSlots.length} / {requiredSlots}{" "}
// // //               per week
// // //             </Text>
// // //           </View>
// // //         )}

// // //         {/* SLOT */}
// // //         <View
// // //           style={[
// // //             styles.slotCardAvailable,
// // //             selected && styles.slotCardSelected,
// // //           ]}
// // //         >
// // //           <View style={styles.slotHeaderRow}>
// // //             <View style={styles.statusBadge}>
// // //               <View style={styles.statusDot} />
// // //               <Text style={styles.statusText}>
// // //                 {selected ? "Slot Selected" : "Available Slot"}
// // //               </Text>
// // //             </View>
// // //           </View>

// // //           <View style={styles.slotDetailGrid}>
// // //             <View style={styles.slotDetailItem}>
// // //               <Icon name="event" size={16} color="#475569" />
// // //               <Text style={styles.slotDetailText}>{item?.day}</Text>
// // //             </View>

// // //             <View style={styles.slotDetailItem}>
// // //               <Icon name="schedule" size={16} color="#475569" />
// // //               <Text style={styles.slotDetailText}>{item?.time}</Text>
// // //             </View>
// // //           </View>

// // //           <Text style={styles.availabilityMessage}>
// // //             {item?.availability_message || "LT room is available for this slot."}
// // //           </Text>
// // //         </View>

// // //         {/* SELECT BUTTON */}
// // //         <TouchableOpacity
// // //           style={[
// // //             styles.requestButton,
// // //             selected && styles.requestButtonSelected,
// // //           ]}
// // //           activeOpacity={0.8}
// // //           onPress={() => toggleTutorSelection(item)}
// // //         >
// // //           <Icon
// // //             name={selected ? "check-circle" : "add-circle-outline"}
// // //             size={18}
// // //             color="#FFFFFF"
// // //           />
// // //           <Text style={styles.requestButtonText}>
// // //             {selected
// // //               ? "Slot Selected (tap to remove)"
// // //               : tutorSelected
// // //               ? `Add Slot (${tutorSelectedSlots.length}/${requiredSlots})`
// // //               : "Select Slot"}
// // //           </Text>
// // //         </TouchableOpacity>
// // //       </View>
// // //     );
// // //   };

// // //   // ======================================================
// // //   // MAIN UI
// // //   // ======================================================

// // //   return (
// // //     <SafeAreaView style={styles.container}>
// // //       <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />

// // //       {/* TOP BAR */}
// // //       <View style={styles.topBar}>
// // //         <TouchableOpacity
// // //           style={styles.backButton}
// // //           onPress={() => navigation.goBack()}
// // //           hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
// // //         >
// // //           <Icon name="arrow-back" size={22} color="#0F172A" />
// // //         </TouchableOpacity>

// // //         <View style={styles.titleContainer}>
// // //           <Text style={styles.headerSubtitle}>NON-VISITING TUTOR</Text>
// // //           <Text style={styles.headerTitle} numberOfLines={1}>
// // //             {courseName || "Available Tutors"}
// // //           </Text>
// // //         </View>

// // //         <View style={{ width: 40 }} />
// // //       </View>

// // //       {/* MODE INFORMATION */}
// // //       <View style={styles.modeInformation}>
// // //         <View style={styles.modeInformationIcon}>
// // //           <Icon name="home" size={18} color={PRIMARY_COLOR} />
// // //         </View>

// // //         <View style={styles.modeInformationTextContainer}>
// // //           <Text style={styles.modeInformationTitle}>Non-Visiting Learning</Text>
// // //           <Text style={styles.modeInformationText}>
// // //             You will attend your class at the tutor's location in an available
// // //             LT room.
// // //           </Text>
// // //         </View>
// // //       </View>

// // //       {/* PLAN REQUIREMENT BANNER */}
// // //       <View style={styles.planBanner}>
// // //         <Icon name="info-outline" size={18} color={PRIMARY_COLOR} />

// // //         <View style={styles.planBannerTextContainer}>
// // //           <Text style={styles.planBannerTitle}>
// // //             {planTypeState === "Accelerated"
// // //               ? "Fast Track Plan"
// // //               : "Normal Plan"}{" "}
// // //             · select {requiredSlots} slot{requiredSlots > 1 ? "s" : ""} per
// // //             tutor
// // //           </Text>

// // //           <Text style={styles.planBannerText}>
// // //             Only tutors with at least {requiredSlots} common free weekly slot
// // //             {requiredSlots > 1 ? "s" : ""} are shown. Tap {requiredSlots}{" "}
// // //             common slot{requiredSlots > 1 ? "s" : ""} on a tutor card to build
// // //             the weekly schedule, then send the request.
// // //           </Text>
// // //         </View>
// // //       </View>

// // //       {/* SEARCH */}
// // //       <View style={styles.searchSection}>
// // //         <View style={styles.searchInputContainer}>
// // //           <Icon name="search" size={20} color="#94A3B8" />

// // //           <TextInput
// // //             placeholder="Search tutor, previous tutor, institute..."
// // //             placeholderTextColor="#94A3B8"
// // //             value={search}
// // //             onChangeText={setSearch}
// // //             style={styles.searchInput}
// // //             clearButtonMode="while-editing"
// // //           />

// // //           {search.length > 0 && Platform.OS !== "ios" && (
// // //             <TouchableOpacity onPress={() => setSearch("")}>
// // //               <Icon name="close" size={18} color="#94A3B8" />
// // //             </TouchableOpacity>
// // //           )}
// // //         </View>
// // //       </View>

// // //       {/* SORT */}
// // //       <View style={styles.sortSection}>
// // //         <Text style={styles.sortLabel}>Sort by:</Text>
// // //         <View style={styles.sortButtonsRow}>
// // //           {SORT_OPTIONS.map(renderSortButton)}
// // //         </View>
// // //       </View>

// // //       {/* SELECTED TUTOR SUMMARY */}
// // //       {selectedTutors.length > 0 && (
// // //         <View style={styles.selectionBar}>
// // //           <View style={styles.selectionInfo}>
// // //             <View style={styles.selectionCountCircle}>
// // //               <Text style={styles.selectionCountText}>
// // //                 {selectedTutors.length}
// // //               </Text>
// // //             </View>

// // //             <View style={styles.selectionTextContainer}>
// // //               <Text style={styles.selectionTitle}>
// // //                 Tutor{selectedTutors.length === 1 ? "" : "s"} Selected
// // //               </Text>

// // //               <Text style={styles.selectionSubtitle} numberOfLines={1}>
// // //                 {requiredSlots} slot(s) per week per tutor
// // //               </Text>
// // //             </View>
// // //           </View>

// // //           <View style={styles.selectionActions}>
// // //             <TouchableOpacity
// // //               onPress={clearSelectedTutors}
// // //               style={styles.clearButton}
// // //             >
// // //               <Icon name="clear" size={18} color="#64748B" />
// // //             </TouchableOpacity>

// // //             <TouchableOpacity
// // //               onPress={openRequestModal}
// // //               style={styles.continueButton}
// // //             >
// // //               <Text style={styles.continueButtonText}>Continue</Text>
// // //               <Icon name="arrow-forward" size={17} color="#FFFFFF" />
// // //             </TouchableOpacity>
// // //           </View>
// // //         </View>
// // //       )}

// // //       {/* TUTOR LIST */}
// // //       {loading ? (
// // //         <View style={styles.centerContainer}>
// // //           <ActivityIndicator size="large" color={PRIMARY_COLOR} />
// // //           <Text style={styles.loadingText}>Finding available tutors...</Text>
// // //         </View>
// // //       ) : (
// // //         <FlatList
// // //           data={filteredTutors}
// // //           keyExtractor={(item) => String(item.id)}
// // //           renderItem={renderTutor}
// // //           extraData={selectedTutors}
// // //           contentContainerStyle={[
// // //             styles.listContent,
// // //             selectedTutors.length > 0 && styles.listContentWithSelection,
// // //           ]}
// // //           showsVerticalScrollIndicator={false}
// // //           keyboardShouldPersistTaps="handled"
// // //           ListEmptyComponent={
// // //             <View style={styles.emptyContainer}>
// // //               <View style={styles.emptyIconCircle}>
// // //                 <Icon name="meeting-room" size={32} color="#94A3B8" />
// // //               </View>

// // //               <Text style={styles.emptyTitle}>No Tutors Available</Text>

// // //               <Text style={styles.emptySubtext}>
// // //                 {search
// // //                   ? "No tutor matches your search."
// // //                   : emptyMessage || DEFAULT_EMPTY_MESSAGE}
// // //               </Text>
// // //             </View>
// // //           }
// // //         />
// // //       )}

// // //       {/* REQUEST MODAL */}
// // //       <Modal
// // //         visible={requestModal}
// // //         transparent
// // //         animationType="fade"
// // //         onRequestClose={closeRequestModal}
// // //       >
// // //         <View style={styles.modalOverlay}>
// // //           <View style={styles.modalCard}>
// // //             {/* MODAL HEADER */}
// // //             <View style={styles.modalHeader}>
// // //               <View style={styles.modalHeaderTextContainer}>
// // //                 <Text style={styles.modalHeaderTitle}>Class Request</Text>
// // //                 <Text style={styles.modalHeaderSubtitle}>
// // //                   {selectedTutors.length} tutor
// // //                   {selectedTutors.length === 1 ? "" : "s"} selected
// // //                 </Text>
// // //               </View>

// // //               <TouchableOpacity
// // //                 onPress={closeRequestModal}
// // //                 disabled={requestLoading}
// // //                 style={styles.modalCloseButton}
// // //               >
// // //                 <Icon name="close" size={20} color="#64748B" />
// // //               </TouchableOpacity>
// // //             </View>

// // //             <ScrollView
// // //               showsVerticalScrollIndicator={false}
// // //               keyboardShouldPersistTaps="handled"
// // //               contentContainerStyle={styles.modalBody}
// // //             >
// // //               {/* SELECTED TUTORS */}
// // //               <Text style={styles.fieldLabel}>Selected Tutors</Text>

// // //               <View style={styles.selectedTutorsContainer}>
// // //                 {selectedTutors.map((tutor, index) => (
// // //                   <View
// // //                     key={`${tutor.tutor_id}-${index}`}
// // //                     style={styles.selectedTutorRow}
// // //                   >
// // //                     <View style={styles.selectedTutorAvatar}>
// // //                       <Text style={styles.selectedTutorAvatarText}>
// // //                         {tutor?.tutor_name
// // //                           ? tutor.tutor_name.charAt(0).toUpperCase()
// // //                           : "T"}
// // //                       </Text>
// // //                     </View>

// // //                     <View style={styles.selectedTutorInfo}>
// // //                       <Text style={styles.selectedTutorName} numberOfLines={1}>
// // //                         {tutor.tutor_name}
// // //                       </Text>

// // //                       <Text
// // //                         style={styles.selectedTutorDetails}
// // //                         numberOfLines={1}
// // //                       >
// // //                         {tutor.institute || "Institute unavailable"}
// // //                       </Text>

// // //                       <Text style={styles.selectedTutorRoom} numberOfLines={1}>
// // //                         {tutor.lt_room_name || "LT Room"} • Remaining:{" "}
// // //                         {tutor.lt_remaining_capacity}
// // //                       </Text>

// // //                       {(tutor.slots || []).map((slot, slotIndex) => (
// // //                         <Text
// // //                           key={`${slot.day}-${slot.time}-${slotIndex}`}
// // //                           style={styles.selectedTutorDetails}
// // //                         >
// // //                           Slot {slotIndex + 1}: {slot.day} • {slot.time}
// // //                         </Text>
// // //                       ))}
// // //                     </View>

// // //                     <TouchableOpacity
// // //                       disabled={requestLoading}
// // //                       onPress={() => removeTutorCompletely(tutor.tutor_id)}
// // //                       style={styles.removeTutorButton}
// // //                     >
// // //                       <Icon name="close" size={18} color="#64748B" />
// // //                     </TouchableOpacity>
// // //                   </View>
// // //                 ))}
// // //               </View>

// // //               {/* SELECTED SLOTS */}
// // //               <View style={styles.summaryCard}>
// // //                 <Text style={styles.summaryTitle}>
// // //                   Weekly Schedule ({requiredSlots} slot
// // //                   {requiredSlots > 1 ? "s" : ""} per week per tutor)
// // //                 </Text>

// // //                 {selectedTutors.map((tutor, tutorIndex) => (
// // //                   <View
// // //                     key={`${tutor.tutor_id}-${tutorIndex}`}
// // //                     style={{ marginTop: 6 }}
// // //                   >
// // //                     <View style={styles.summaryRow}>
// // //                       <Icon name="person" size={16} color={PRIMARY_COLOR} />
// // //                       <Text style={styles.summaryText}>
// // //                         {tutorIndex + 1}. {tutor.tutor_name}
// // //                       </Text>
// // //                     </View>

// // //                     {(tutor.slots || []).map((slot, slotIndex) => (
// // //                       <View
// // //                         key={`${slot.day}-${slot.time}-${slotIndex}`}
// // //                         style={[styles.summaryRow, { marginLeft: 22 }]}
// // //                       >
// // //                         <Text style={styles.summaryText}>
// // //                           Slot {slotIndex + 1}: {slot.day} • {slot.time}
// // //                         </Text>
// // //                       </View>
// // //                     ))}
// // //                   </View>
// // //                 ))}

// // //                 <View style={styles.summaryModeRow}>
// // //                   <Icon name="home" size={16} color={PRIMARY_COLOR} />
// // //                   <Text style={styles.summaryModeText}>
// // //                     Student will visit the tutor's location
// // //                   </Text>
// // //                 </View>

// // //                 <View style={styles.summaryModeRow}>
// // //                   <Icon name="meeting-room" size={16} color={PRIMARY_COLOR} />
// // //                   <Text style={styles.summaryModeText}>
// // //                     LT room availability confirmed
// // //                   </Text>
// // //                 </View>
// // //               </View>

// // //               {/* INFO */}
// // //               <View style={styles.infoNotice}>
// // //                 <Icon name="info-outline" size={18} color={PRIMARY_COLOR} />
// // //                 <Text style={styles.infoNoticeText}>
// // //                   The first selected tutor will receive your request first. If
// // //                   the tutor does not accept within 2 minutes, the request can
// // //                   move to the next selected tutor.
// // //                 </Text>
// // //               </View>

// // //               {/* ===================================== */}
// // //               {/* LEARNING MODE */}
// // //               {/* ===================================== */}

// // //               {/* <Text style={styles.fieldLabel}>Learning Mode</Text>

// // //               <View style={styles.segmentedControl}>
// // //                 <TouchableOpacity
// // //                   style={[
// // //                     styles.segmentButton,
// // //                     learningMode === "FullTime" && styles.segmentButtonActive,
// // //                   ]}
// // //                   onPress={() => setLearningMode("FullTime")}
// // //                   disabled={requestLoading}
// // //                 >
// // //                   <Text
// // //                     style={[
// // //                       styles.segmentText,
// // //                       learningMode === "FullTime" && styles.segmentTextActive,
// // //                     ]}
// // //                   >
// // //                     Full Time
// // //                   </Text>
// // //                 </TouchableOpacity>

// // //                 <TouchableOpacity
// // //                   style={[
// // //                     styles.segmentButton,
// // //                     learningMode === "SpecificTime" &&
// // //                       styles.segmentButtonActive,
// // //                   ]}
// // //                   onPress={() => setLearningMode("SpecificTime")}
// // //                   disabled={requestLoading}
// // //                 >
// // //                   <Text
// // //                     style={[
// // //                       styles.segmentText,
// // //                       learningMode === "SpecificTime" &&
// // //                         styles.segmentTextActive,
// // //                     ]}
// // //                   >
// // //                     Specific Time
// // //                   </Text>
// // //                 </TouchableOpacity>
// // //               </View> */}

// // //               {/* DURATION */}
// // //               {/* {learningMode === "SpecificTime" && (
// // //                 <View style={styles.durationSection}>
// // //                   <Text style={styles.fieldLabel}>Duration Value</Text>

// // //                   <View style={styles.textInputWrapper}>
// // //                     <Icon
// // //                       name="timer"
// // //                       size={18}
// // //                       color="#94A3B8"
// // //                       style={{ marginRight: 8 }}
// // //                     />

// // //                     <TextInput
// // //                       placeholder="e.g. 4"
// // //                       placeholderTextColor="#94A3B8"
// // //                       keyboardType="numeric"
// // //                       value={learningDuration}
// // //                       onChangeText={setLearningDuration}
// // //                       style={styles.modalTextInput}
// // //                       editable={!requestLoading}
// // //                     />
// // //                   </View>

// // //                   <Text style={[styles.fieldLabel, { marginTop: 14 }]}>
// // //                     Duration Unit
// // //                   </Text>

// // //                   <View style={styles.unitChipContainer}>
// // //                     {DURATION_UNITS.map((unit) => {
// // //                       const isSelected = learningDurationUnit === unit;

// // //                       return (
// // //                         <TouchableOpacity
// // //                           key={unit}
// // //                           style={[
// // //                             styles.unitChip,
// // //                             isSelected && styles.unitChipSelected,
// // //                           ]}
// // //                           onPress={() => setLearningDurationUnit(unit)}
// // //                           disabled={requestLoading}
// // //                         >
// // //                           <Text
// // //                             style={[
// // //                               styles.unitChipText,
// // //                               isSelected && styles.unitChipTextSelected,
// // //                             ]}
// // //                           >
// // //                             {unit}
// // //                           </Text>
// // //                         </TouchableOpacity>
// // //                       );
// // //                     })}
// // //                   </View>
// // //                 </View>
// // //               )} */}

// // //               <Text style={styles.fieldLabel}>Enrolled course plan</Text>
// // //               <Text style={{ color: "#64748B", fontSize: 13, marginBottom: 12 }}>
// // //                 {planType === "Accelerated" ? "Fast track" : "Normal"}: {planWeeks} weeks · {planClassesPerWeek} class(es) per week · 16 classes total. The saved plan will be used. Matching weekly availability is required.
// // //               </Text>

// // //               {/* MODAL ACTIONS */}
// // //               <View style={styles.modalActions}>
// // //                 <TouchableOpacity
// // //                   disabled={requestLoading}
// // //                   style={[
// // //                     styles.submitButton,
// // //                     requestLoading && styles.disabledButton,
// // //                   ]}
// // //                   onPress={sendRequest}
// // //                 >
// // //                   {requestLoading ? (
// // //                     <ActivityIndicator size="small" color="#FFFFFF" />
// // //                   ) : (
// // //                     <>
// // //                       <Icon
// // //                         name="send"
// // //                         size={17}
// // //                         color="#FFFFFF"
// // //                         style={{ marginRight: 7 }}
// // //                       />
// // //                       <Text style={styles.submitButtonText}>
// // //                         Send Request to {selectedTutors.length} Tutor
// // //                         {selectedTutors.length === 1 ? "" : "s"}
// // //                       </Text>
// // //                     </>
// // //                   )}
// // //                 </TouchableOpacity>

// // //                 <TouchableOpacity
// // //                   disabled={requestLoading}
// // //                   style={styles.cancelButton}
// // //                   onPress={closeRequestModal}
// // //                 >
// // //                   <Text style={styles.cancelButtonText}>Cancel</Text>
// // //                 </TouchableOpacity>
// // //               </View>
// // //             </ScrollView>
// // //           </View>
// // //         </View>
// // //       </Modal>
// // //     </SafeAreaView>
// // //   );
// // // };

// // // // ======================================================
// // // // STYLES
// // // // ======================================================

// // // const styles = StyleSheet.create({
// // //   container: {
// // //     flex: 1,
// // //     backgroundColor: "#F8FAFC",
// // //   },

// // //   // TOP BAR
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

// // //   titleContainer: {
// // //     alignItems: "center",
// // //     flex: 1,
// // //   },

// // //   headerSubtitle: {
// // //     fontSize: 10,
// // //     fontWeight: "700",
// // //     color: PRIMARY_COLOR,
// // //     textTransform: "uppercase",
// // //     letterSpacing: 0.6,
// // //   },

// // //   headerTitle: {
// // //     fontSize: 16,
// // //     fontWeight: "700",
// // //     color: "#0F172A",
// // //     marginTop: 2,
// // //   },

// // //   // MODE INFORMATION
// // //   modeInformation: {
// // //     marginHorizontal: 16,
// // //     marginTop: 12,
// // //     padding: 11,
// // //     borderRadius: 12,
// // //     backgroundColor: "#F0FDFA",
// // //     borderWidth: 1,
// // //     borderColor: "#CCFBF1",
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //   },

// // //   modeInformationIcon: {
// // //     width: 34,
// // //     height: 34,
// // //     borderRadius: 17,
// // //     backgroundColor: "#FFFFFF",
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //   },

// // //   modeInformationTextContainer: {
// // //     flex: 1,
// // //     marginLeft: 9,
// // //   },

// // //   modeInformationTitle: {
// // //     fontSize: 12,
// // //     fontWeight: "700",
// // //     color: "#115E59",
// // //   },

// // //   modeInformationText: {
// // //     fontSize: 11,
// // //     color: "#0F766E",
// // //     marginTop: 2,
// // //     lineHeight: 16,
// // //   },

// // //   // SEARCH
// // //   searchSection: {
// // //     paddingHorizontal: 16,
// // //     paddingTop: 12,
// // //     paddingBottom: 8,
// // //   },

// // //   searchInputContainer: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     backgroundColor: "#FFFFFF",
// // //     borderRadius: 12,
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

// // //   // SORT
// // //   sortSection: {
// // //     paddingHorizontal: 16,
// // //     paddingBottom: 12,
// // //     paddingTop: 4,
// // //     backgroundColor: "#F8FAFC",
// // //   },

// // //   sortLabel: {
// // //     fontSize: 13,
// // //     fontWeight: "700",
// // //     color: "#334155",
// // //     marginBottom: 8,
// // //   },

// // //   sortButtonsRow: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     justifyContent: "space-between",
// // //   },

// // //   sortButton: {
// // //     flex: 1,
// // //     height: 38,
// // //     borderRadius: 20,
// // //     borderWidth: 1,
// // //     borderColor: "#CBD5E1",
// // //     backgroundColor: "#F1F5F9",
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //     marginHorizontal: 3,
// // //   },

// // //   sortButtonActive: {
// // //     backgroundColor: PRIMARY_COLOR,
// // //     borderColor: PRIMARY_COLOR,
// // //   },

// // //   sortButtonText: {
// // //     fontSize: 12,
// // //     fontWeight: "600",
// // //     color: "#475569",
// // //   },

// // //   sortButtonTextActive: {
// // //     color: "#FFFFFF",
// // //     fontWeight: "700",
// // //   },

// // //   // SELECTION BAR
// // //   selectionBar: {
// // //     marginHorizontal: 16,
// // //     marginBottom: 10,
// // //     paddingHorizontal: 10,
// // //     paddingVertical: 10,
// // //     borderRadius: 12,
// // //     backgroundColor: "#FFFFFF",
// // //     borderWidth: 1,
// // //     borderColor: "#D1FAE5",
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     justifyContent: "space-between",
// // //   },

// // //   selectionInfo: {
// // //     flex: 1,
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //   },

// // //   selectionCountCircle: {
// // //     width: 34,
// // //     height: 34,
// // //     borderRadius: 17,
// // //     backgroundColor: PRIMARY_COLOR,
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //   },

// // //   selectionCountText: {
// // //     color: "#FFFFFF",
// // //     fontSize: 14,
// // //     fontWeight: "700",
// // //   },

// // //   selectionTextContainer: {
// // //     flex: 1,
// // //     marginLeft: 9,
// // //   },

// // //   selectionTitle: {
// // //     fontSize: 13,
// // //     fontWeight: "700",
// // //     color: "#0F172A",
// // //   },

// // //   selectionSubtitle: {
// // //     fontSize: 11,
// // //     color: "#64748B",
// // //     marginTop: 2,
// // //   },

// // //   selectionActions: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     marginLeft: 8,
// // //   },

// // //   clearButton: {
// // //     width: 36,
// // //     height: 36,
// // //     borderRadius: 18,
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //     backgroundColor: "#F1F5F9",
// // //     marginRight: 6,
// // //   },

// // //   continueButton: {
// // //     height: 36,
// // //     paddingHorizontal: 12,
// // //     borderRadius: 9,
// // //     backgroundColor: PRIMARY_COLOR,
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //   },

// // //   continueButtonText: {
// // //     color: "#FFFFFF",
// // //     fontSize: 12,
// // //     fontWeight: "700",
// // //     marginRight: 5,
// // //   },

// // //   // LOADING
// // //   centerContainer: {
// // //     flex: 1,
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //     padding: 24,
// // //   },

// // //   loadingText: {
// // //     marginTop: 12,
// // //     color: "#64748B",
// // //     fontSize: 14,
// // //     fontWeight: "500",
// // //   },

// // //   // LIST
// // //   listContent: {
// // //     paddingHorizontal: 16,
// // //     paddingBottom: 40,
// // //   },

// // //   listContentWithSelection: {
// // //     paddingBottom: 60,
// // //   },

// // //   // CARD
// // //   card: {
// // //     backgroundColor: "#FFFFFF",
// // //     borderRadius: 16,
// // //     padding: 16,
// // //     marginBottom: 16,
// // //     borderWidth: 1,
// // //     borderColor: "#E2E8F0",
// // //     shadowColor: "#0F172A",
// // //     shadowOffset: { width: 0, height: 2 },
// // //     shadowOpacity: 0.04,
// // //     shadowRadius: 8,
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

// // //   avatarContainer: {
// // //     width: 44,
// // //     height: 44,
// // //     borderRadius: 22,
// // //     backgroundColor: "#EFF6FF",
// // //     borderWidth: 1,
// // //     borderColor: "#DBEAFE",
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //   },

// // //   avatarText: {
// // //     fontSize: 18,
// // //     fontWeight: "700",
// // //     color: PRIMARY_COLOR,
// // //   },

// // //   headerInfo: {
// // //     flex: 1,
// // //     marginLeft: 12,
// // //     marginRight: 8,
// // //   },

// // //   tutorName: {
// // //     fontSize: 16,
// // //     fontWeight: "700",
// // //     color: "#0F172A",
// // //   },

// // //   ratingRow: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     marginTop: 2,
// // //   },

// // //   ratingVal: {
// // //     fontSize: 13,
// // //     fontWeight: "700",
// // //     color: "#0F172A",
// // //     marginLeft: 4,
// // //   },

// // //   reviewCount: {
// // //     fontSize: 13,
// // //     color: "#64748B",
// // //     marginLeft: 4,
// // //   },

// // //   // CHECKBOX
// // //   checkbox: {
// // //     width: 26,
// // //     height: 26,
// // //     borderRadius: 13,
// // //     borderWidth: 2,
// // //     borderColor: "#CBD5E1",
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //   },

// // //   checkboxSelected: {
// // //     backgroundColor: PRIMARY_COLOR,
// // //     borderColor: PRIMARY_COLOR,
// // //   },

// // //   // TUTOR INFO
// // //   tutorInfoRow: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     marginTop: 12,
// // //     paddingTop: 10,
// // //     borderTopWidth: 1,
// // //     borderTopColor: "#F1F5F9",
// // //   },

// // //   infoItem: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     flex: 1,
// // //     marginRight: 8,
// // //   },

// // //   infoText: {
// // //     flex: 1,
// // //     fontSize: 12,
// // //     color: "#475569",
// // //     marginLeft: 5,
// // //   },

// // //   // LAB / LANGUAGES / PREVIOUS TEACHERS
// // //   labRow: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     marginTop: 10,
// // //   },

// // //   labText: {
// // //     fontSize: 12,
// // //     fontWeight: "600",
// // //     marginLeft: 6,
// // //   },

// // //   chipsSection: {
// // //     marginTop: 10,
// // //   },

// // //   chipsLabel: {
// // //     fontSize: 11,
// // //     fontWeight: "700",
// // //     color: "#64748B",
// // //     textTransform: "uppercase",
// // //     marginBottom: 5,
// // //   },

// // //   chipsWrap: {
// // //     flexDirection: "row",
// // //     flexWrap: "wrap",
// // //   },

// // //   languageChip: {
// // //     backgroundColor: "#EFF6FF",
// // //     borderWidth: 1,
// // //     borderColor: "#DBEAFE",
// // //     borderRadius: 8,
// // //     paddingHorizontal: 8,
// // //     paddingVertical: 4,
// // //     marginRight: 6,
// // //     marginBottom: 6,
// // //   },

// // //   languageChipText: {
// // //     fontSize: 11,
// // //     fontWeight: "600",
// // //     color: "#1D4ED8",
// // //   },

// // //   previousTeacherRow: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     marginTop: 3,
// // //   },

// // //   previousTeacherText: {
// // //     flex: 1,
// // //     fontSize: 12,
// // //     color: "#475569",
// // //     marginLeft: 5,
// // //   },

// // //   moreText: {
// // //     fontSize: 11,
// // //     color: "#94A3B8",
// // //     marginTop: 3,
// // //   },

// // //   // FEE
// // //   feeRow: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     marginTop: 10,
// // //   },

// // //   feeText: {
// // //     fontSize: 13,
// // //     fontWeight: "700",
// // //     color: PRIMARY_COLOR,
// // //     marginLeft: 6,
// // //   },

// // //   // LOCATION
// // //   locationContainer: {
// // //     marginTop: 9,
// // //     paddingTop: 9,
// // //     borderTopWidth: 1,
// // //     borderTopColor: "#F1F5F9",
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     justifyContent: "space-between",
// // //   },

// // //   metaRow: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     flex: 1,
// // //     marginRight: 8,
// // //   },

// // //   metaText: {
// // //     flex: 1,
// // //     fontSize: 12,
// // //     color: "#475569",
// // //     marginLeft: 6,
// // //   },

// // //   modeBadge: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     paddingHorizontal: 8,
// // //     paddingVertical: 5,
// // //     borderRadius: 8,
// // //     backgroundColor: "#F0FDFA",
// // //     borderWidth: 1,
// // //     borderColor: "#CCFBF1",
// // //   },

// // //   modeBadgeText: {
// // //     fontSize: 10,
// // //     fontWeight: "700",
// // //     color: "#0F766E",
// // //     marginLeft: 4,
// // //   },

// // //   // LT ROOM
// // //   ltRoomCard: {
// // //     marginTop: 12,
// // //     padding: 12,
// // //     borderRadius: 12,
// // //     backgroundColor: "#F8FAFC",
// // //     borderWidth: 1,
// // //     borderColor: "#E2E8F0",
// // //   },

// // //   ltRoomHeader: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     justifyContent: "space-between",
// // //   },

// // //   ltRoomTitleRow: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     flex: 1,
// // //   },

// // //   ltRoomTitle: {
// // //     fontSize: 13,
// // //     fontWeight: "700",
// // //     color: "#0F172A",
// // //     marginLeft: 7,
// // //   },

// // //   ltAvailableBadge: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     paddingHorizontal: 7,
// // //     paddingVertical: 4,
// // //     borderRadius: 7,
// // //     backgroundColor: "#DCFCE7",
// // //   },

// // //   ltAvailableDot: {
// // //     width: 6,
// // //     height: 6,
// // //     borderRadius: 3,
// // //     backgroundColor: "#16A34A",
// // //     marginRight: 5,
// // //   },

// // //   ltAvailableText: {
// // //     fontSize: 10,
// // //     fontWeight: "700",
// // //     color: "#15803D",
// // //   },

// // //   ltRoomStats: {
// // //     flexDirection: "row",
// // //     flexWrap: "wrap",
// // //     marginTop: 9,
// // //   },

// // //   ltRoomStat: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     marginRight: 12,
// // //     marginTop: 4,
// // //   },

// // //   ltRoomStatText: {
// // //     fontSize: 11,
// // //     color: "#64748B",
// // //     marginLeft: 4,
// // //   },

// // //   ltRoomRemainingText: {
// // //     fontSize: 11,
// // //     fontWeight: "700",
// // //     color: PRIMARY_COLOR,
// // //     marginLeft: 4,
// // //   },

// // //   // SLOT
// // //   slotCardAvailable: {
// // //     borderRadius: 12,
// // //     padding: 12,
// // //     marginTop: 12,
// // //     backgroundColor: "#F0FDF4",
// // //     borderWidth: 1,
// // //     borderColor: "#DCFCE7",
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

// // //   planBannerTextContainer: {
// // //     flex: 1,
// // //     marginLeft: 8,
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

// // //   slotHeaderRow: {
// // //     flexDirection: "row",
// // //     justifyContent: "space-between",
// // //     alignItems: "center",
// // //   },

// // //   statusBadge: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     paddingHorizontal: 8,
// // //     paddingVertical: 4,
// // //     borderRadius: 6,
// // //     backgroundColor: "#DCFCE7",
// // //   },

// // //   statusDot: {
// // //     width: 6,
// // //     height: 6,
// // //     borderRadius: 3,
// // //     marginRight: 6,
// // //     backgroundColor: "#16A34A",
// // //   },

// // //   statusText: {
// // //     fontSize: 12,
// // //     fontWeight: "600",
// // //     color: "#15803D",
// // //   },

// // //   slotDetailGrid: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     marginTop: 8,
// // //   },

// // //   slotDetailItem: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     marginRight: 16,
// // //   },

// // //   slotDetailText: {
// // //     fontSize: 13,
// // //     fontWeight: "600",
// // //     color: "#334155",
// // //     marginLeft: 6,
// // //   },

// // //   availabilityMessage: {
// // //     fontSize: 11,
// // //     color: "#15803D",
// // //     marginTop: 8,
// // //     lineHeight: 16,
// // //   },

// // //   // REQUEST BUTTON
// // //   requestButton: {
// // //     backgroundColor: PRIMARY_COLOR,
// // //     borderRadius: 10,
// // //     height: 44,
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //     marginTop: 14,
// // //   },

// // //   requestButtonSelected: {
// // //     backgroundColor: "#15803D",
// // //   },

// // //   requestButtonText: {
// // //     color: "#FFFFFF",
// // //     fontSize: 14,
// // //     fontWeight: "600",
// // //     marginLeft: 6,
// // //   },

// // //   // EMPTY
// // //   emptyContainer: {
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //     paddingVertical: 48,
// // //     paddingHorizontal: 24,
// // //   },

// // //   emptyIconCircle: {
// // //     width: 64,
// // //     height: 64,
// // //     borderRadius: 32,
// // //     backgroundColor: "#F1F5F9",
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //     marginBottom: 12,
// // //   },

// // //   emptyTitle: {
// // //     fontSize: 16,
// // //     fontWeight: "700",
// // //     color: "#0F172A",
// // //   },

// // //   emptySubtext: {
// // //     fontSize: 13,
// // //     color: "#64748B",
// // //     textAlign: "center",
// // //     marginTop: 4,
// // //     lineHeight: 18,
// // //   },

// // //   // MODAL
// // //   modalOverlay: {
// // //     flex: 1,
// // //     backgroundColor: "rgba(15, 23, 42, 0.5)",
// // //     justifyContent: "center",
// // //     padding: 20,
// // //   },

// // //   modalCard: {
// // //     backgroundColor: "#FFFFFF",
// // //     borderRadius: 20,
// // //     maxHeight: "88%",
// // //     shadowColor: "#000",
// // //     shadowOffset: { width: 0, height: 10 },
// // //     shadowOpacity: 0.15,
// // //     shadowRadius: 20,
// // //     elevation: 10,
// // //     overflow: "hidden",
// // //   },

// // //   modalHeader: {
// // //     flexDirection: "row",
// // //     justifyContent: "space-between",
// // //     alignItems: "center",
// // //     paddingHorizontal: 20,
// // //     paddingVertical: 16,
// // //     borderBottomWidth: 1,
// // //     borderBottomColor: "#F1F5F9",
// // //   },

// // //   modalHeaderTextContainer: {
// // //     flex: 1,
// // //   },

// // //   modalHeaderTitle: {
// // //     fontSize: 18,
// // //     fontWeight: "700",
// // //     color: "#0F172A",
// // //   },

// // //   modalHeaderSubtitle: {
// // //     fontSize: 12,
// // //     color: "#64748B",
// // //     marginTop: 2,
// // //   },

// // //   modalCloseButton: {
// // //     padding: 4,
// // //   },

// // //   modalBody: {
// // //     padding: 20,
// // //   },

// // //   // SELECTED TUTORS
// // //   selectedTutorsContainer: {
// // //     marginBottom: 16,
// // //   },

// // //   selectedTutorRow: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     backgroundColor: "#F8FAFC",
// // //     borderWidth: 1,
// // //     borderColor: "#E2E8F0",
// // //     borderRadius: 10,
// // //     padding: 9,
// // //     marginBottom: 7,
// // //   },

// // //   selectedTutorAvatar: {
// // //     width: 34,
// // //     height: 34,
// // //     borderRadius: 17,
// // //     backgroundColor: "#EFF6FF",
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //   },

// // //   selectedTutorAvatarText: {
// // //     fontSize: 14,
// // //     fontWeight: "700",
// // //     color: PRIMARY_COLOR,
// // //   },

// // //   selectedTutorInfo: {
// // //     flex: 1,
// // //     marginLeft: 9,
// // //   },

// // //   selectedTutorName: {
// // //     fontSize: 13,
// // //     fontWeight: "700",
// // //     color: "#0F172A",
// // //   },

// // //   selectedTutorDetails: {
// // //     fontSize: 11,
// // //     color: "#64748B",
// // //     marginTop: 2,
// // //   },

// // //   selectedTutorRoom: {
// // //     fontSize: 10,
// // //     fontWeight: "600",
// // //     color: PRIMARY_COLOR,
// // //     marginTop: 2,
// // //   },

// // //   removeTutorButton: {
// // //     width: 32,
// // //     height: 32,
// // //     borderRadius: 16,
// // //     backgroundColor: "#E2E8F0",
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //   },

// // //   // SUMMARY
// // //   summaryCard: {
// // //     backgroundColor: "#F8FAFC",
// // //     borderRadius: 12,
// // //     padding: 12,
// // //     borderWidth: 1,
// // //     borderColor: "#E2E8F0",
// // //     marginBottom: 16,
// // //   },

// // //   summaryTitle: {
// // //     fontSize: 12,
// // //     fontWeight: "700",
// // //     color: "#64748B",
// // //     textTransform: "uppercase",
// // //     marginBottom: 8,
// // //   },

// // //   summaryRow: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     marginBottom: 4,
// // //   },

// // //   summaryText: {
// // //     fontSize: 13,
// // //     fontWeight: "600",
// // //     color: "#0F172A",
// // //     marginLeft: 8,
// // //   },

// // //   summaryModeRow: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     marginTop: 6,
// // //     paddingTop: 7,
// // //     borderTopWidth: 1,
// // //     borderTopColor: "#E2E8F0",
// // //   },

// // //   summaryModeText: {
// // //     flex: 1,
// // //     fontSize: 12,
// // //     fontWeight: "600",
// // //     color: "#0F766E",
// // //     marginLeft: 8,
// // //   },

// // //   // INFO NOTICE
// // //   infoNotice: {
// // //     flexDirection: "row",
// // //     alignItems: "flex-start",
// // //     backgroundColor: "#F0FDFA",
// // //     borderWidth: 1,
// // //     borderColor: "#CCFBF1",
// // //     borderRadius: 10,
// // //     padding: 11,
// // //     marginBottom: 16,
// // //   },

// // //   infoNoticeText: {
// // //     flex: 1,
// // //     fontSize: 12,
// // //     lineHeight: 17,
// // //     color: "#115E59",
// // //     marginLeft: 8,
// // //   },

// // //   // FORM
// // //   fieldLabel: {
// // //     fontSize: 13,
// // //     fontWeight: "600",
// // //     color: "#334155",
// // //     marginBottom: 8,
// // //   },

// // //   segmentedControl: {
// // //     flexDirection: "row",
// // //     backgroundColor: "#F1F5F9",
// // //     borderRadius: 10,
// // //     padding: 3,
// // //     marginBottom: 16,
// // //   },

// // //   segmentButton: {
// // //     flex: 1,
// // //     paddingVertical: 10,
// // //     alignItems: "center",
// // //     borderRadius: 8,
// // //   },

// // //   segmentButtonActive: {
// // //     backgroundColor: "#FFFFFF",
// // //     shadowColor: "#000",
// // //     shadowOffset: { width: 0, height: 1 },
// // //     shadowOpacity: 0.08,
// // //     shadowRadius: 2,
// // //     elevation: 1,
// // //   },

// // //   segmentText: {
// // //     fontSize: 13,
// // //     fontWeight: "600",
// // //     color: "#64748B",
// // //   },

// // //   segmentTextActive: {
// // //     color: PRIMARY_COLOR,
// // //   },

// // //   // DURATION
// // //   durationSection: {
// // //     marginBottom: 16,
// // //   },

// // //   textInputWrapper: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     borderWidth: 1,
// // //     borderColor: "#CBD5E1",
// // //     borderRadius: 10,
// // //     paddingHorizontal: 12,
// // //     height: 44,
// // //   },

// // //   modalTextInput: {
// // //     flex: 1,
// // //     fontSize: 14,
// // //     color: "#0F172A",
// // //   },

// // //   unitChipContainer: {
// // //     flexDirection: "row",
// // //     justifyContent: "space-between",
// // //   },

// // //   unitChip: {
// // //     flex: 1,
// // //     paddingVertical: 10,
// // //     alignItems: "center",
// // //     borderRadius: 8,
// // //     borderWidth: 1,
// // //     borderColor: "#E2E8F0",
// // //     backgroundColor: "#F8FAFC",
// // //     marginHorizontal: 3,
// // //   },

// // //   unitChipSelected: {
// // //     borderColor: PRIMARY_COLOR,
// // //     backgroundColor: "#EFF6FF",
// // //   },

// // //   unitChipText: {
// // //     fontSize: 12,
// // //     fontWeight: "600",
// // //     color: "#64748B",
// // //   },

// // //   unitChipTextSelected: {
// // //     color: PRIMARY_COLOR,
// // //   },

// // //   // MODAL ACTIONS
// // //   modalActions: {
// // //     marginTop: 8,
// // //   },

// // //   submitButton: {
// // //     backgroundColor: PRIMARY_COLOR,
// // //     borderRadius: 10,
// // //     minHeight: 46,
// // //     paddingHorizontal: 12,
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //   },

// // //   submitButtonText: {
// // //     color: "#FFFFFF",
// // //     fontSize: 14,
// // //     fontWeight: "600",
// // //   },

// // //   disabledButton: {
// // //     opacity: 0.6,
// // //   },

// // //   cancelButton: {
// // //     height: 40,
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //     marginTop: 6,
// // //   },

// // //   cancelButtonText: {
// // //     color: "#64748B",
// // //     fontSize: 14,
// // //     fontWeight: "600",
// // //   },
// // // });

// // // export default StudentFindTutorNonVisiting;


















































// // // // import React, { useEffect, useRef, useState } from "react";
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

// // // // const PRIMARY_COLOR = colors?.primary || "#249688";

// // // // const DURATION_UNITS = ["Days", "Weeks", "Months"];

// // // // // Backend accepts: institute | feedback | grade | fee
// // // // const SORT_OPTIONS = [
// // // //   { key: "institute", label: "Institute" },
// // // //   { key: "feedback", label: "Feedback" },
// // // //   { key: "grade", label: "Grade" },
// // // //   { key: "fee", label: "Payment" },
// // // // ];

// // // // const DEFAULT_EMPTY_MESSAGE =
// // // //   "No approved Non-Visiting tutors have an available common slot and LT room for this course.";

// // // // // ======================================================
// // // // // HELPERS
// // // // // ======================================================

// // // // const toNumber = (value, fallback = 0) => {
// // // //   const n = Number(value);
// // // //   return Number.isFinite(n) ? n : fallback;
// // // // };

// // // // const parseBoolean = (value) => {
// // // //   if (value === true || value === 1) return true;
// // // //   if (value === false || value === 0) return false;
// // // //   if (typeof value === "string") {
// // // //     const v = value.trim().toLowerCase();
// // // //     if (v === "true" || v === "1" || v === "yes") return true;
// // // //     if (v === "false" || v === "0" || v === "no") return false;
// // // //   }
// // // //   return null; // unknown / not provided
// // // // };

// // // // const StudentFindTutorNonVisiting = ({ navigation, route }) => {
// // // //   const { courseId, courseName, planType, planWeeks, planClassesPerWeek } = route.params || {};

// // // //   // ======================================================
// // // //   // STATE
// // // //   // ======================================================

// // // //   const [tutorsData, setTutorsData] = useState([]);
// // // //   const [loading, setLoading] = useState(true);
// // // //   const [search, setSearch] = useState("");
// // // //   const [sortBy, setSortBy] = useState("feedback");
// // // //   const [emptyMessage, setEmptyMessage] = useState("");

// // // //   const [selectedTutors, setSelectedTutors] = useState([]);
// // // //   const [selectedRequestDay, setSelectedRequestDay] = useState("");
// // // //   const [selectedRequestTime, setSelectedRequestTime] = useState("");

// // // //   const [requestModal, setRequestModal] = useState(false);
// // // //   const [learningMode, setLearningMode] = useState("FullTime");
// // // //   const [learningDuration, setLearningDuration] = useState("");
// // // //   const [learningDurationUnit, setLearningDurationUnit] = useState("Weeks");

// // // //   // =====================================
// // // //   // ACCELERATED COURSE PLAN
// // // //   // =====================================
// // // //   const [requestLoading, setRequestLoading] = useState(false);

// // // //   // Prevents an older response from overwriting a newer one
// // // //   const fetchIdRef = useRef(0);

// // // //   // ======================================================
// // // //   // FETCH TUTORS
// // // //   // ======================================================

// // // //   useEffect(() => {
// // // //     fetchTutors(sortBy);
// // // //     // eslint-disable-next-line react-hooks/exhaustive-deps
// // // //   }, [sortBy]);

// // // //   const fetchTutors = async (selectedSort = "feedback") => {
// // // //     const myFetchId = ++fetchIdRef.current;
// // // //     const isLatest = () => myFetchId === fetchIdRef.current;

// // // //     try {
// // // //       setLoading(true);

// // // //       if (!courseId) {
// // // //         Alert.alert("Error", "Course information is missing.");
// // // //         navigation.goBack();
// // // //         return;
// // // //       }

// // // //       const token = await AsyncStorage.getItem("token");

// // // //       if (!token) {
// // // //         Alert.alert(
// // // //           "Authentication Error",
// // // //           "Your login session has expired. Please login again."
// // // //         );
// // // //         setTutorsData([]);
// // // //         return;
// // // //       }

// // // //       // Backend only needs courseId + sortBy
// // // //       const url =
// // // //         `${BASE_URL}/Student/search-non-visiting-tutors` +
// // // //         `?courseId=${encodeURIComponent(courseId)}` +
// // // //         `&sortBy=${encodeURIComponent(selectedSort)}`;

// // // //       console.log("SEARCH NON-VISITING TUTORS:", url);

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
// // // //       } catch (error) {
// // // //         console.log("JSON PARSE ERROR:", error);
// // // //         data = { message: responseText || "Invalid server response." };
// // // //       }

// // // //       console.log("NON-VISITING SEARCH STATUS:", response.status);

// // // //       // Ignore outdated responses
// // // //       if (!isLatest()) {
// // // //         return;
// // // //       }

// // // //       // ---------------- SUCCESS ----------------
// // // //       if (response.ok) {
// // // //         setTutorsData(Array.isArray(data?.tutors) ? data.tutors : []);
// // // //         setEmptyMessage("");
// // // //         return;
// // // //       }

// // // //       // ---------------- ERRORS ----------------
// // // //       setTutorsData([]);

// // // //       // 401: student / token problem
// // // //       if (response.status === 401) {
// // // //         setEmptyMessage("");
// // // //         Alert.alert(
// // // //           "Authentication Error",
// // // //           data?.message || "Your login session has expired. Please login again."
// // // //         );
// // // //         return;
// // // //       }

// // // //       // 404: course not found, student has no schedules,
// // // //       // or no tutor / LT room available. Show inside the empty state.
// // // //       if (response.status === 404) {
// // // //         setEmptyMessage(data?.message || DEFAULT_EMPTY_MESSAGE);
// // // //         return;
// // // //       }

// // // //       // Anything else (500 etc.)
// // // //       setEmptyMessage(
// // // //         data?.message || "Unable to load available tutors right now."
// // // //       );

// // // //       Alert.alert("Error", data?.message || "Unable to load available tutors.");
// // // //     } catch (error) {
// // // //       console.log("FETCH NON-VISITING TUTORS ERROR:", error);

// // // //       if (isLatest()) {
// // // //         setTutorsData([]);
// // // //         setEmptyMessage("Unable to connect to the server.");
// // // //         Alert.alert("Error", "Unable to load available tutors.");
// // // //       }
// // // //     } finally {
// // // //       if (isLatest()) {
// // // //         setLoading(false);
// // // //       }
// // // //     }
// // // //   };

// // // //   // ======================================================
// // // //   // SMALL GETTERS
// // // //   // ======================================================

// // // //   const getInstitute = (item) => item?.institute || "Institute unavailable";
// // // //   const getGrade = (item) => item?.grade || "N/A";
// // // //   const getHourlyRate = (item) => toNumber(item?.hourly_rate, 0);
// // // //   const getRating = (item) => toNumber(item?.average_rating, 0);
// // // //   const getReviewCount = (item) => toNumber(item?.total_reviews, 0);
// // // //   const getRoomCapacity = (item) => toNumber(item?.lt_room_capacity, 0);
// // // //   const getBookedCount = (item) => toNumber(item?.lt_booked_count, 0);
// // // //   const getRemainingCapacity = (item) =>
// // // //     toNumber(item?.lt_remaining_capacity, 0);

// // // //   // ======================================================
// // // //   // SELECTION HELPERS
// // // //   // ======================================================

// // // //   // Tutor selected at all (any slot)
// // // //   const isTutorSelected = (tutorId) =>
// // // //     selectedTutors.some((t) => Number(t?.tutor_id) === Number(tutorId));

// // // //   // Exact tutor + day + time selected (used for card highlight)
// // // //   const isSlotSelected = (item) =>
// // // //     selectedTutors.some(
// // // //       (t) =>
// // // //         Number(t?.tutor_id) === Number(item?.tutor_id) &&
// // // //         String(t?.day || "").trim() === String(item?.day || "").trim() &&
// // // //         String(t?.time || "").trim() === String(item?.time || "").trim()
// // // //     );

// // // //   const clearSelectedTutors = () => {
// // // //     if (requestLoading) return;
// // // //     setSelectedTutors([]);
// // // //     setSelectedRequestDay("");
// // // //     setSelectedRequestTime("");
// // // //   };

// // // //   const toggleTutorSelection = (item) => {
// // // //     const tutorId = Number(item?.tutor_id);

// // // //     if (!tutorId) {
// // // //       Alert.alert("Error", "Invalid tutor selected.");
// // // //       return;
// // // //     }

// // // //     // ---------------- REMOVE ----------------
// // // //     if (isSlotSelected(item)) {
// // // //       const updatedTutors = selectedTutors.filter(
// // // //         (t) => Number(t?.tutor_id) !== tutorId
// // // //       );

// // // //       setSelectedTutors(updatedTutors);

// // // //       if (updatedTutors.length === 0) {
// // // //         setSelectedRequestDay("");
// // // //         setSelectedRequestTime("");
// // // //         // Close the request modal if the last tutor was removed from it
// // // //         setRequestModal(false);
// // // //       }
// // // //       return;
// // // //     }

// // // //     // ---------------- VALIDATE SLOT ----------------
// // // //     if (item?.is_available !== true) {
// // // //       Alert.alert(
// // // //         "Tutor Unavailable",
// // // //         item?.availability_message || "This tutor slot is not available."
// // // //       );
// // // //       return;
// // // //     }

// // // //     const itemDay = String(item?.day || "").trim();
// // // //     const itemTime = String(item?.time || "").trim();

// // // //     if (!itemDay || !itemTime) {
// // // //       Alert.alert(
// // // //         "Invalid Slot",
// // // //         "This tutor does not have a valid available day and time."
// // // //       );
// // // //       return;
// // // //     }

// // // //     // Same tutor already selected with a different slot
// // // //     if (isTutorSelected(tutorId)) {
// // // //       Alert.alert(
// // // //         "Tutor Already Selected",
// // // //         "This tutor is already selected with another slot. Remove that selection first to choose a different slot."
// // // //       );
// // // //       return;
// // // //     }

// // // //     // All selected tutors must share the same day & time
// // // //     if (
// // // //       selectedTutors.length > 0 &&
// // // //       (selectedRequestDay !== itemDay || selectedRequestTime !== itemTime)
// // // //     ) {
// // // //       Alert.alert(
// // // //         "Different Time Slot",
// // // //         `Please select tutors with the same day and time.\n\nCurrently selected:\n${selectedRequestDay} • ${selectedRequestTime}\n\nThis tutor:\n${itemDay} • ${itemTime}`
// // // //       );
// // // //       return;
// // // //     }

// // // //     // ---------------- ADD ----------------
// // // //     const tutorObject = {
// // // //       tutor_id: tutorId,
// // // //       tutor_name: item?.tutor_name || "Tutor",
// // // //       location: item?.location || "",
// // // //       qualification: item?.qualification || "",
// // // //       experience: item?.experience ?? "",
// // // //       teaching_mode: item?.teaching_mode || "Non-Visiting",
// // // //       course_id: item?.course_id ?? Number(courseId),
// // // //       institute: item?.institute || "",
// // // //       grade: item?.grade || "",
// // // //       lab_completed: item?.lab_completed ?? null,
// // // //       previous_teachers: Array.isArray(item?.previous_teachers)
// // // //         ? item.previous_teachers
// // // //         : [],
// // // //       programming_languages: Array.isArray(item?.programming_languages)
// // // //         ? item.programming_languages
// // // //         : [],
// // // //       hourly_rate: item?.hourly_rate ?? 0,
// // // //       average_rating: item?.average_rating ?? 0,
// // // //       total_reviews: item?.total_reviews ?? 0,
// // // //       lt_room_id: item?.lt_room_id ?? null,
// // // //       lt_room_name: item?.lt_room_name || "",
// // // //       lt_room_capacity: item?.lt_room_capacity ?? 0,
// // // //       lt_booked_count: item?.lt_booked_count ?? 0,
// // // //       lt_remaining_capacity: item?.lt_remaining_capacity ?? 0,
// // // //       day: itemDay,
// // // //       time: itemTime,
// // // //       is_available: true,
// // // //       availability_message: item?.availability_message || "Available",
// // // //     };

// // // //     setSelectedTutors((previous) => [...previous, tutorObject]);
// // // //     setSelectedRequestDay(itemDay);
// // // //     setSelectedRequestTime(itemTime);
// // // //   };

// // // //   // ======================================================
// // // //   // MODAL HELPERS
// // // //   // ======================================================


// // // //   const resetLearningFields = () => {
// // // //     setLearningMode("FullTime");
// // // //     setLearningDuration("");
// // // //     setLearningDurationUnit("Weeks");

// // // //   };

// // // //   const openRequestModal = () => {
// // // //     if (selectedTutors.length === 0) {
// // // //       Alert.alert("Select Tutor", "Please select at least one tutor.");
// // // //       return;
// // // //     }

// // // //     if (!selectedRequestDay || !selectedRequestTime) {
// // // //       Alert.alert("Missing Schedule", "Selected tutor schedule is missing.");
// // // //       return;
// // // //     }

// // // //     resetLearningFields();
// // // //     setRequestModal(true);
// // // //   };

// // // //   const closeRequestModal = () => {
// // // //     if (requestLoading) return;

// // // //     setRequestModal(false);
// // // //     resetLearningFields();
// // // //   };

// // // //   // ======================================================
// // // //   // SEND REQUEST
// // // //   // ======================================================

  
// // // // const sendRequest = async () => {
// // // //   if (requestLoading) return;

// // // //   try {
// // // //     // =====================================
// // // //     // STEP 1: BASIC VALIDATION
// // // //     // =====================================

// // // //     if (!selectedTutors.length) {
// // // //       Alert.alert("Validation Error", "Please select at least one tutor.");
// // // //       return;
// // // //     }

// // // //     if (!courseId) {
// // // //       Alert.alert("Validation Error", "Course is not selected.");
// // // //       return;
// // // //     }

// // // //     if (!selectedRequestDay || !selectedRequestTime) {
// // // //       Alert.alert("Validation Error", "Please select a valid day and time.");
// // // //       return;
// // // //     }

// // // //     if (!learningMode) {
// // // //       Alert.alert("Validation Error", "Learning mode is required.");
// // // //       return;
// // // //     }

// // // //     // =====================================
// // // //     // STEP 2: LEARNING MODE VALIDATION
// // // //     // =====================================

// // // //     let durationValue = null;
// // // //     let durationUnitValue = null;

// // // //     if (learningMode === "SpecificTime") {
// // // //       const duration = Number(learningDuration);

// // // //       if (
// // // //         !String(learningDuration).trim() ||
// // // //         !Number.isFinite(duration) ||
// // // //         duration <= 0
// // // //       ) {
// // // //         Alert.alert(
// // // //           "Validation Error",
// // // //           "Please enter a valid learning duration."
// // // //         );
// // // //         return;
// // // //       }

// // // //       if (!DURATION_UNITS.includes(learningDurationUnit)) {
// // // //         Alert.alert("Validation Error", "Please select a valid duration unit.");
// // // //         return;
// // // //       }

// // // //       durationValue = duration;
// // // //       durationUnitValue = learningDurationUnit;
// // // //     }

// // // //     // =====================================
// // // //     // STEP 3: VALIDATE TUTOR IDS
// // // //     // =====================================

// // // //     const tutorIds = [
// // // //       ...new Set(
// // // //         selectedTutors
// // // //           .map((tutor) => Number(tutor.tutor_id))
// // // //           .filter((id) => Number.isInteger(id) && id > 0)
// // // //       ),
// // // //     ];

// // // //     if (!tutorIds.length) {
// // // //       Alert.alert("Validation Error", "No valid tutor was selected.");
// // // //       return;
// // // //     }

// // // //     // The backend uses the plan saved at course enrollment.

// // // //     // =====================================
// // // //     // STEP 5: CREATE BACKEND REQUEST BODY
// // // //     // =====================================

// // // //     const requestBody = {
// // // //       course_id: Number(courseId),
// // // //       tutor_requests: selectedTutors.map(tutor => ({
// // // //         tutor_id: Number(tutor.tutor_id),
// // // //         day: String(tutor.day || "").trim(),
// // // //         time: String(tutor.time || "").trim(),
// // // //       })),

// // // //       learning_mode: learningMode,

// // // //       learning_duration: durationValue,

// // // //       learning_duration_unit: durationUnitValue,

// // // //     };

// // // //     console.log(
// // // //       "CREATE TUTOR REQUEST BODY:",
// // // //       JSON.stringify(requestBody, null, 2)
// // // //     );

// // // //     // =====================================
// // // //     // STEP 6: AUTHENTICATION
// // // //     // =====================================

// // // //     const token = await AsyncStorage.getItem("token");

// // // //     if (!token) {
// // // //       Alert.alert(
// // // //         "Authentication Error",
// // // //         "Your login session has expired. Please login again."
// // // //       );
// // // //       return;
// // // //     }

// // // //     // =====================================
// // // //     // STEP 7: SEND REQUEST
// // // //     // =====================================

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
// // // //       data = responseText ? JSON.parse(responseText) : {};
// // // //     } catch (error) {
// // // //       data = {
// // // //         message: responseText || "Invalid server response.",
// // // //       };
// // // //     }

// // // //     console.log("CREATE REQUEST STATUS:", response.status);
// // // //     console.log("CREATE REQUEST RESPONSE:", data);

// // // //     // =====================================
// // // //     // STEP 8: SUCCESS RESPONSE
// // // //     // =====================================

// // // //     if (response.ok && data?.success !== false) {
// // // //       const totalTutors = data?.total_tutors ?? tutorIds.length;

// // // //       setRequestModal(false);

// // // //       setSelectedTutors([]);
// // // //       setSelectedRequestDay("");
// // // //       setSelectedRequestTime("");

// // // //       resetLearningFields();

// // // //       let successMessage =
// // // //         data?.message || "Tutor request created successfully.";

// // // //       successMessage += `\n\nRequest Group ID: ${
// // // //         data?.request_group_id ?? "N/A"
// // // //       }`;

// // // //       successMessage += `\nRequest ID: ${
// // // //         data?.request_id ?? "N/A"
// // // //       }`;

// // // //       successMessage += `\n\nTotal Tutors: ${totalTutors}`;

// // // //       successMessage += `\n\nCourse Plan: ${
// // // //         data?.plan_type || planType
// // // //       }`;

// // // //       successMessage += `\nOriginal Duration: ${
// // // //         data?.original_duration_weeks ?? "N/A"
// // // //       } weeks`;

// // // //       successMessage += `\nOriginal Classes Per Week: ${
// // // //         data?.original_classes_per_week ?? "N/A"
// // // //       }`;

// // // //       successMessage += `\nRequested Duration: ${
// // // //         data?.requested_duration_weeks ?? "N/A"
// // // //       } weeks`;

// // // //       successMessage += `\nRequested Classes Per Week: ${
// // // //         data?.requested_classes_per_week ?? "N/A"
// // // //       }`;

// // // //       successMessage += `\nTotal Classes: ${
// // // //         data?.total_classes ?? "N/A"
// // // //       }`;

// // // //       successMessage += `\n\nStart Date: ${
// // // //         data?.start_date ?? "N/A"
// // // //       }`;

// // // //       if (data?.current_tutor_id) {
// // // //         successMessage += `\n\nFirst Tutor ID: ${data.current_tutor_id}`;
// // // //       }

// // // //       if (data?.response_deadline) {
// // // //         successMessage += "\nFirst tutor has 2 minutes to accept.";
// // // //       }

// // // //       Alert.alert(
// // // //         "Request Sent Successfully",
// // // //         successMessage,
// // // //         [
// // // //           {
// // // //             text: "OK",
// // // //             onPress: () => {
// // // //               fetchTutors(sortBy);
// // // //             },
// // // //           },
// // // //         ]
// // // //       );

// // // //       return;
// // // //     }

// // // //     // =====================================
// // // //     // STEP 9: BACKEND VALIDATION ERRORS
// // // //     // =====================================

// // // //     const serverMessage =
// // // //       data?.message ||
// // // //       data?.error ||
// // // //       data?.title ||
// // // //       data?.detail ||
// // // //       `Server returned HTTP ${response.status}.`;

// // // //     let additionalMessage = "";

// // // //     if (data?.request_group_id) {
// // // //       additionalMessage +=
// // // //         `\n\nRequest Group ID: ${data.request_group_id}`;
// // // //     }

// // // //     if (data?.original_total_classes != null) {
// // // //       additionalMessage +=
// // // //         `\n\nOriginal Total Classes: ${data.original_total_classes}`;
// // // //     }

// // // //     if (data?.requested_total_classes != null) {
// // // //       additionalMessage +=
// // // //         `\nRequested Total Classes: ${data.requested_total_classes}`;
// // // //     }

// // // //     if (
// // // //       Array.isArray(data?.missing_tutor_ids) &&
// // // //       data.missing_tutor_ids.length > 0
// // // //     ) {
// // // //       additionalMessage +=
// // // //         `\n\nMissing Tutor IDs: ${data.missing_tutor_ids.join(", ")}`;
// // // //     }

// // // //     if (data?.error) {
// // // //       additionalMessage += `\n\nDetails: ${data.error}`;
// // // //     }

// // // //     Alert.alert(
// // // //       `Request Failed (${response.status})`,
// // // //       `${serverMessage}${additionalMessage}`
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


// // // //   // ======================================================
// // // //   // FLATTEN BACKEND RESPONSE
// // // //   //
// // // //   // Backend: one object per tutor with common_slots[].
// // // //   // Backend already keeps only tutors having at least one
// // // //   // available slot, but it can also return non-available
// // // //   // slots (reschedule/preschedule), so only is_available
// // // //   // slots are shown. Backend sort order is preserved.
// // // //   // ======================================================

// // // //   const flattenedTutors = tutorsData.flatMap((tutor) => {
// // // //     const slots = Array.isArray(tutor?.common_slots) ? tutor.common_slots : [];

// // // //     return slots
// // // //       .filter(
// // // //         (slot) =>
// // // //           slot?.is_available === true &&
// // // //           String(slot?.day || "").trim() !== "" &&
// // // //           String(slot?.time || "").trim() !== ""
// // // //       )
// // // //       .map((slot, index) => {
// // // //         const day = String(slot.day).trim();
// // // //         const time = String(slot.time).trim();

// // // //         return {
// // // //           id: `${tutor.tutor_id}-${day}-${time}-${
// // // //             slot.lt_room_id ?? "room"
// // // //           }-${index}`,

// // // //           // TUTOR
// // // //           tutor_id: tutor?.tutor_id,
// // // //           tutor_name: tutor?.tutor_name || "Tutor",
// // // //           location: tutor?.location || "",
// // // //           qualification: tutor?.qualification || "",
// // // //           experience: tutor?.experience ?? "",
// // // //           teaching_mode: tutor?.teaching_mode || "Non-Visiting",

// // // //           // COURSE
// // // //           course_id: tutor?.course_id ?? Number(courseId),
// // // //           institute: tutor?.institute || "",
// // // //           grade: tutor?.grade || "",
// // // //           lab_completed: tutor?.lab_completed ?? null,
// // // //           previous_teachers: Array.isArray(tutor?.previous_teachers)
// // // //             ? tutor.previous_teachers
// // // //             : [],
// // // //           programming_languages: Array.isArray(tutor?.programming_languages)
// // // //             ? tutor.programming_languages
// // // //             : [],

// // // //           // PAYMENT / FEEDBACK
// // // //           hourly_rate: tutor?.hourly_rate ?? 0,
// // // //           average_rating: tutor?.average_rating ?? 0,
// // // //           total_reviews: tutor?.total_reviews ?? 0,

// // // //           // SLOT
// // // //           day,
// // // //           time,
// // // //           is_available: true,
// // // //           availability_message: slot?.availability_message || "Available",

// // // //           // LT ROOM
// // // //           lt_room_id: slot?.lt_room_id ?? null,
// // // //           lt_room_name: slot?.lt_room_name || "LT Room",
// // // //           lt_room_capacity: slot?.lt_room_capacity ?? 0,
// // // //           lt_booked_count: slot?.lt_booked_count ?? 0,
// // // //           lt_remaining_capacity: slot?.lt_remaining_capacity ?? 0,
// // // //         };
// // // //       });
// // // //   });

// // // //   // ======================================================
// // // //   // SEARCH FILTER
// // // //   // Supports tutor name, previous teacher name,
// // // //   // institute, qualification, programming language,
// // // //   // previous teacher institute and study year.
// // // //   // ======================================================

// // // //   const searchText = String(search || "").trim().toLowerCase();

// // // //   const filteredTutors = flattenedTutors.filter((item) => {
// // // //     if (!searchText) return true;

// // // //     const tutorName = String(item?.tutor_name || "").toLowerCase();
// // // //     const institute = String(item?.institute || "").toLowerCase();
// // // //     const qualification = String(item?.qualification || "").toLowerCase();

// // // //     const languages = (
// // // //       Array.isArray(item?.programming_languages)
// // // //         ? item.programming_languages
// // // //         : []
// // // //     )
// // // //       .map((language) => String(language?.language_name || "").toLowerCase())
// // // //       .join(" ");

// // // //     const previousTeachers = Array.isArray(item?.previous_teachers)
// // // //       ? item.previous_teachers
// // // //       : [];

// // // //     const previousTeacherMatches = previousTeachers.some((teacher) => {
// // // //       const teacherName = String(teacher?.teacher_name || "").toLowerCase();
// // // //       const teacherInstitute = String(teacher?.institute || "").toLowerCase();
// // // //       const studyYear = String(teacher?.study_year || "").toLowerCase();
// // // //       const description = String(teacher?.description || "").toLowerCase();

// // // //       return (
// // // //         teacherName.includes(searchText) ||
// // // //         teacherInstitute.includes(searchText) ||
// // // //         studyYear.includes(searchText) ||
// // // //         description.includes(searchText)
// // // //       );
// // // //     });

// // // //     return (
// // // //       tutorName.includes(searchText) ||
// // // //       institute.includes(searchText) ||
// // // //       qualification.includes(searchText) ||
// // // //       languages.includes(searchText) ||
// // // //       previousTeacherMatches
// // // //     );
// // // //   });

// // // //   // ======================================================
// // // //   // SORT BUTTON
// // // //   // ======================================================

// // // //   const renderSortButton = (option) => {
// // // //     const active = sortBy === option.key;

// // // //     return (
// // // //       <TouchableOpacity
// // // //         key={option.key}
// // // //         activeOpacity={0.8}
// // // //         style={[styles.sortButton, active && styles.sortButtonActive]}
// // // //         onPress={() => {
// // // //           if (sortBy === option.key) return;
// // // //           setSortBy(option.key);
// // // //         }}
// // // //       >
// // // //         <Text
// // // //           style={[styles.sortButtonText, active && styles.sortButtonTextActive]}
// // // //         >
// // // //           {option.label}
// // // //         </Text>
// // // //       </TouchableOpacity>
// // // //     );
// // // //   };

// // // //   // ======================================================
// // // //   // RENDER TUTOR
// // // //   // ======================================================

// // // //   const renderTutor = ({ item }) => {
// // // //     const selected = isSlotSelected(item);

// // // //     const rating = getRating(item);
// // // //     const reviews = getReviewCount(item);
// // // //     const institute = getInstitute(item);
// // // //     const grade = getGrade(item);
// // // //     const hourlyRate = getHourlyRate(item);
// // // //     const roomCapacity = getRoomCapacity(item);
// // // //     const bookedCount = getBookedCount(item);
// // // //     const remainingCapacity = getRemainingCapacity(item);

// // // //     const labCompleted = parseBoolean(item?.lab_completed);
// // // //     const languages = Array.isArray(item?.programming_languages)
// // // //       ? item.programming_languages
// // // //       : [];
// // // //     const previousTeachers = Array.isArray(item?.previous_teachers)
// // // //       ? item.previous_teachers
// // // //       : [];

// // // //     return (
// // // //       <View style={[styles.card, selected && styles.cardSelected]}>
// // // //         {/* HEADER */}
// // // //         <View style={styles.cardHeader}>
// // // //           <View style={styles.avatarContainer}>
// // // //             <Text style={styles.avatarText}>
// // // //               {item?.tutor_name ? item.tutor_name.charAt(0).toUpperCase() : "T"}
// // // //             </Text>
// // // //           </View>

// // // //           <View style={styles.headerInfo}>
// // // //             <Text style={styles.tutorName} numberOfLines={1}>
// // // //               {item?.tutor_name || "Tutor"}
// // // //             </Text>

// // // //             <View style={styles.ratingRow}>
// // // //               <Icon name="star" size={16} color="#F59E0B" />
// // // //               <Text style={styles.ratingVal}>{rating.toFixed(1)}</Text>
// // // //               <Text style={styles.reviewCount}>({reviews} reviews)</Text>
// // // //             </View>
// // // //           </View>

// // // //           <View style={[styles.checkbox, selected && styles.checkboxSelected]}>
// // // //             {selected && <Icon name="check" size={18} color="#FFFFFF" />}
// // // //           </View>
// // // //         </View>

// // // //         {/* INSTITUTE / GRADE */}
// // // //         <View style={styles.tutorInfoRow}>
// // // //           <View style={styles.infoItem}>
// // // //             <Icon name="school" size={15} color="#64748B" />
// // // //             <Text style={styles.infoText} numberOfLines={1}>
// // // //               {institute}
// // // //             </Text>
// // // //           </View>

// // // //           <View style={styles.infoItem}>
// // // //             <Icon name="grade" size={15} color="#64748B" />
// // // //             <Text style={styles.infoText}>Grade: {grade}</Text>
// // // //           </View>
// // // //         </View>

// // // //         {/* QUALIFICATION / EXPERIENCE */}
// // // //         <View style={styles.tutorInfoRow}>
// // // //           <View style={styles.infoItem}>
// // // //             <Icon name="workspace-premium" size={15} color="#64748B" />
// // // //             <Text style={styles.infoText} numberOfLines={1}>
// // // //               {item?.qualification || "Qualification unavailable"}
// // // //             </Text>
// // // //           </View>

// // // //           <View style={styles.infoItem}>
// // // //             <Icon name="work" size={15} color="#64748B" />
// // // //             <Text style={styles.infoText} numberOfLines={1}>
// // // //               {item?.experience !== "" && item?.experience != null
// // // //                 ? `${item.experience} years`
// // // //                 : "Experience N/A"}
// // // //             </Text>
// // // //           </View>
// // // //         </View>

// // // //         {/* LAB COMPLETED */}
// // // //         {labCompleted !== null && (
// // // //           <View style={styles.labRow}>
// // // //             <Icon
// // // //               name={labCompleted ? "check-circle" : "cancel"}
// // // //               size={16}
// // // //               color={labCompleted ? "#16A34A" : "#94A3B8"}
// // // //             />
// // // //             <Text
// // // //               style={[
// // // //                 styles.labText,
// // // //                 { color: labCompleted ? "#15803D" : "#64748B" },
// // // //               ]}
// // // //             >
// // // //               {labCompleted ? "Lab completed" : "Lab not completed"}
// // // //             </Text>
// // // //           </View>
// // // //         )}

// // // //         {/* PROGRAMMING LANGUAGES */}
// // // //         {languages.length > 0 && (
// // // //           <View style={styles.chipsSection}>
// // // //             <Text style={styles.chipsLabel}>Programming Languages</Text>
// // // //             <View style={styles.chipsWrap}>
// // // //               {languages.map((lang, index) => (
// // // //                 <View
// // // //                   key={`${lang?.language_id ?? index}-${index}`}
// // // //                   style={styles.languageChip}
// // // //                 >
// // // //                   <Text style={styles.languageChipText}>
// // // //                     {lang?.language_name || "Language"}
// // // //                   </Text>
// // // //                 </View>
// // // //               ))}
// // // //             </View>
// // // //           </View>
// // // //         )}

// // // //         {/* PREVIOUS TEACHERS */}
// // // //         {previousTeachers.length > 0 && (
// // // //           <View style={styles.chipsSection}>
// // // //             <Text style={styles.chipsLabel}>Previous Teachers</Text>
// // // //             {previousTeachers.slice(0, 3).map((teacher, index) => (
// // // //               <View
// // // //                 key={`${teacher?.previous_teacher_id ?? index}-${index}`}
// // // //                 style={styles.previousTeacherRow}
// // // //               >
// // // //                 <Icon name="person-outline" size={14} color="#64748B" />
// // // //                 <Text style={styles.previousTeacherText} numberOfLines={1}>
// // // //                   {teacher?.teacher_name || "Teacher"}
// // // //                   {teacher?.institute ? ` • ${teacher.institute}` : ""}
// // // //                   {teacher?.study_year ? ` • ${teacher.study_year}` : ""}
// // // //                 </Text>
// // // //               </View>
// // // //             ))}
// // // //             {previousTeachers.length > 3 && (
// // // //               <Text style={styles.moreText}>
// // // //                 +{previousTeachers.length - 3} more
// // // //               </Text>
// // // //             )}
// // // //           </View>
// // // //         )}

// // // //         {/* PAYMENT */}
// // // //         <View style={styles.feeRow}>
// // // //           <Icon name="payments" size={17} color={PRIMARY_COLOR} />
// // // //           <Text style={styles.feeText}>Rs. {hourlyRate} / hour</Text>
// // // //         </View>

// // // //         {/* LOCATION */}
// // // //         <View style={styles.locationContainer}>
// // // //           <View style={styles.metaRow}>
// // // //             <Icon name="place" size={17} color="#64748B" />
// // // //             <Text style={styles.metaText} numberOfLines={2}>
// // // //               {item?.location || "Tutor location unavailable"}
// // // //             </Text>
// // // //           </View>

// // // //           <View style={styles.modeBadge}>
// // // //             <Icon name="home" size={14} color={PRIMARY_COLOR} />
// // // //             <Text style={styles.modeBadgeText}>Non-Visiting</Text>
// // // //           </View>
// // // //         </View>

// // // //         {/* LT ROOM */}
// // // //         <View style={styles.ltRoomCard}>
// // // //           <View style={styles.ltRoomHeader}>
// // // //             <View style={styles.ltRoomTitleRow}>
// // // //               <Icon name="meeting-room" size={18} color={PRIMARY_COLOR} />
// // // //               <Text style={styles.ltRoomTitle}>
// // // //                 {item?.lt_room_name || "LT Room"}
// // // //               </Text>
// // // //             </View>

// // // //             <View style={styles.ltAvailableBadge}>
// // // //               <View style={styles.ltAvailableDot} />
// // // //               <Text style={styles.ltAvailableText}>Available</Text>
// // // //             </View>
// // // //           </View>

// // // //           <View style={styles.ltRoomStats}>
// // // //             <View style={styles.ltRoomStat}>
// // // //               <Icon name="groups" size={16} color="#64748B" />
// // // //               <Text style={styles.ltRoomStatText}>
// // // //                 Capacity: {roomCapacity}
// // // //               </Text>
// // // //             </View>

// // // //             <View style={styles.ltRoomStat}>
// // // //               <Icon name="person" size={16} color="#64748B" />
// // // //               <Text style={styles.ltRoomStatText}>Booked: {bookedCount}</Text>
// // // //             </View>

// // // //             <View style={styles.ltRoomStat}>
// // // //               <Icon name="event-seat" size={16} color={PRIMARY_COLOR} />
// // // //               <Text style={styles.ltRoomRemainingText}>
// // // //                 Remaining: {remainingCapacity}
// // // //               </Text>
// // // //             </View>
// // // //           </View>
// // // //         </View>

// // // //         {/* SLOT */}
// // // //         <View style={styles.slotCardAvailable}>
// // // //           <View style={styles.slotHeaderRow}>
// // // //             <View style={styles.statusBadge}>
// // // //               <View style={styles.statusDot} />
// // // //               <Text style={styles.statusText}>Available Slot</Text>
// // // //             </View>
// // // //           </View>

// // // //           <View style={styles.slotDetailGrid}>
// // // //             <View style={styles.slotDetailItem}>
// // // //               <Icon name="event" size={16} color="#475569" />
// // // //               <Text style={styles.slotDetailText}>{item?.day}</Text>
// // // //             </View>

// // // //             <View style={styles.slotDetailItem}>
// // // //               <Icon name="schedule" size={16} color="#475569" />
// // // //               <Text style={styles.slotDetailText}>{item?.time}</Text>
// // // //             </View>
// // // //           </View>

// // // //           <Text style={styles.availabilityMessage}>
// // // //             {item?.availability_message || "LT room is available for this slot."}
// // // //           </Text>
// // // //         </View>

// // // //         {/* SELECT BUTTON */}
// // // //         <TouchableOpacity
// // // //           style={[
// // // //             styles.requestButton,
// // // //             selected && styles.requestButtonSelected,
// // // //           ]}
// // // //           activeOpacity={0.8}
// // // //           onPress={() => toggleTutorSelection(item)}
// // // //         >
// // // //           <Icon
// // // //             name={selected ? "check-circle" : "add-circle-outline"}
// // // //             size={18}
// // // //             color="#FFFFFF"
// // // //           />
// // // //           <Text style={styles.requestButtonText}>
// // // //             {selected ? "Tutor Selected" : "Select Tutor"}
// // // //           </Text>
// // // //         </TouchableOpacity>
// // // //       </View>
// // // //     );
// // // //   };

// // // //   // ======================================================
// // // //   // MAIN UI
// // // //   // ======================================================

// // // //   return (
// // // //     <SafeAreaView style={styles.container}>
// // // //       <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />

// // // //       {/* TOP BAR */}
// // // //       <View style={styles.topBar}>
// // // //         <TouchableOpacity
// // // //           style={styles.backButton}
// // // //           onPress={() => navigation.goBack()}
// // // //           hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
// // // //         >
// // // //           <Icon name="arrow-back" size={22} color="#0F172A" />
// // // //         </TouchableOpacity>

// // // //         <View style={styles.titleContainer}>
// // // //           <Text style={styles.headerSubtitle}>NON-VISITING TUTOR</Text>
// // // //           <Text style={styles.headerTitle} numberOfLines={1}>
// // // //             {courseName || "Available Tutors"}
// // // //           </Text>
// // // //         </View>

// // // //         <View style={{ width: 40 }} />
// // // //       </View>

// // // //       {/* MODE INFORMATION */}
// // // //       <View style={styles.modeInformation}>
// // // //         <View style={styles.modeInformationIcon}>
// // // //           <Icon name="home" size={18} color={PRIMARY_COLOR} />
// // // //         </View>

// // // //         <View style={styles.modeInformationTextContainer}>
// // // //           <Text style={styles.modeInformationTitle}>Non-Visiting Learning</Text>
// // // //           <Text style={styles.modeInformationText}>
// // // //             You will attend your class at the tutor's location in an available
// // // //             LT room.
// // // //           </Text>
// // // //         </View>
// // // //       </View>

// // // //       {/* SEARCH */}
// // // //       <View style={styles.searchSection}>
// // // //         <View style={styles.searchInputContainer}>
// // // //           <Icon name="search" size={20} color="#94A3B8" />

// // // //           <TextInput
// // // //             placeholder="Search tutor, previous tutor, institute..."
// // // //             placeholderTextColor="#94A3B8"
// // // //             value={search}
// // // //             onChangeText={setSearch}
// // // //             style={styles.searchInput}
// // // //             clearButtonMode="while-editing"
// // // //           />

// // // //           {search.length > 0 && Platform.OS !== "ios" && (
// // // //             <TouchableOpacity onPress={() => setSearch("")}>
// // // //               <Icon name="close" size={18} color="#94A3B8" />
// // // //             </TouchableOpacity>
// // // //           )}
// // // //         </View>
// // // //       </View>

// // // //       {/* SORT */}
// // // //       <View style={styles.sortSection}>
// // // //         <Text style={styles.sortLabel}>Sort by:</Text>
// // // //         <View style={styles.sortButtonsRow}>
// // // //           {SORT_OPTIONS.map(renderSortButton)}
// // // //         </View>
// // // //       </View>

// // // //       {/* SELECTED TUTOR SUMMARY */}
// // // //       {selectedTutors.length > 0 && (
// // // //         <View style={styles.selectionBar}>
// // // //           <View style={styles.selectionInfo}>
// // // //             <View style={styles.selectionCountCircle}>
// // // //               <Text style={styles.selectionCountText}>
// // // //                 {selectedTutors.length}
// // // //               </Text>
// // // //             </View>

// // // //             <View style={styles.selectionTextContainer}>
// // // //               <Text style={styles.selectionTitle}>
// // // //                 Tutor{selectedTutors.length === 1 ? "" : "s"} Selected
// // // //               </Text>

// // // //               <Text style={styles.selectionSubtitle} numberOfLines={1}>
// // // //                 {selectedRequestDay} • {selectedRequestTime}
// // // //               </Text>
// // // //             </View>
// // // //           </View>

// // // //           <View style={styles.selectionActions}>
// // // //             <TouchableOpacity
// // // //               onPress={clearSelectedTutors}
// // // //               style={styles.clearButton}
// // // //             >
// // // //               <Icon name="clear" size={18} color="#64748B" />
// // // //             </TouchableOpacity>

// // // //             <TouchableOpacity
// // // //               onPress={openRequestModal}
// // // //               style={styles.continueButton}
// // // //             >
// // // //               <Text style={styles.continueButtonText}>Continue</Text>
// // // //               <Icon name="arrow-forward" size={17} color="#FFFFFF" />
// // // //             </TouchableOpacity>
// // // //           </View>
// // // //         </View>
// // // //       )}

// // // //       {/* TUTOR LIST */}
// // // //       {loading ? (
// // // //         <View style={styles.centerContainer}>
// // // //           <ActivityIndicator size="large" color={PRIMARY_COLOR} />
// // // //           <Text style={styles.loadingText}>Finding available tutors...</Text>
// // // //         </View>
// // // //       ) : (
// // // //         <FlatList
// // // //           data={filteredTutors}
// // // //           keyExtractor={(item) => String(item.id)}
// // // //           renderItem={renderTutor}
// // // //           extraData={selectedTutors}
// // // //           contentContainerStyle={[
// // // //             styles.listContent,
// // // //             selectedTutors.length > 0 && styles.listContentWithSelection,
// // // //           ]}
// // // //           showsVerticalScrollIndicator={false}
// // // //           keyboardShouldPersistTaps="handled"
// // // //           ListEmptyComponent={
// // // //             <View style={styles.emptyContainer}>
// // // //               <View style={styles.emptyIconCircle}>
// // // //                 <Icon name="meeting-room" size={32} color="#94A3B8" />
// // // //               </View>

// // // //               <Text style={styles.emptyTitle}>No Tutors Available</Text>

// // // //               <Text style={styles.emptySubtext}>
// // // //                 {search
// // // //                   ? "No tutor matches your search."
// // // //                   : emptyMessage || DEFAULT_EMPTY_MESSAGE}
// // // //               </Text>
// // // //             </View>
// // // //           }
// // // //         />
// // // //       )}

// // // //       {/* REQUEST MODAL */}
// // // //       <Modal
// // // //         visible={requestModal}
// // // //         transparent
// // // //         animationType="fade"
// // // //         onRequestClose={closeRequestModal}
// // // //       >
// // // //         <View style={styles.modalOverlay}>
// // // //           <View style={styles.modalCard}>
// // // //             {/* MODAL HEADER */}
// // // //             <View style={styles.modalHeader}>
// // // //               <View style={styles.modalHeaderTextContainer}>
// // // //                 <Text style={styles.modalHeaderTitle}>Class Request</Text>
// // // //                 <Text style={styles.modalHeaderSubtitle}>
// // // //                   {selectedTutors.length} tutor
// // // //                   {selectedTutors.length === 1 ? "" : "s"} selected
// // // //                 </Text>
// // // //               </View>

// // // //               <TouchableOpacity
// // // //                 onPress={closeRequestModal}
// // // //                 disabled={requestLoading}
// // // //                 style={styles.modalCloseButton}
// // // //               >
// // // //                 <Icon name="close" size={20} color="#64748B" />
// // // //               </TouchableOpacity>
// // // //             </View>

// // // //             <ScrollView
// // // //               showsVerticalScrollIndicator={false}
// // // //               keyboardShouldPersistTaps="handled"
// // // //               contentContainerStyle={styles.modalBody}
// // // //             >
// // // //               {/* SELECTED TUTORS */}
// // // //               <Text style={styles.fieldLabel}>Selected Tutors</Text>

// // // //               <View style={styles.selectedTutorsContainer}>
// // // //                 {selectedTutors.map((tutor, index) => (
// // // //                   <View
// // // //                     key={`${tutor.tutor_id}-${index}`}
// // // //                     style={styles.selectedTutorRow}
// // // //                   >
// // // //                     <View style={styles.selectedTutorAvatar}>
// // // //                       <Text style={styles.selectedTutorAvatarText}>
// // // //                         {tutor?.tutor_name
// // // //                           ? tutor.tutor_name.charAt(0).toUpperCase()
// // // //                           : "T"}
// // // //                       </Text>
// // // //                     </View>

// // // //                     <View style={styles.selectedTutorInfo}>
// // // //                       <Text style={styles.selectedTutorName} numberOfLines={1}>
// // // //                         {tutor.tutor_name}
// // // //                       </Text>

// // // //                       <Text
// // // //                         style={styles.selectedTutorDetails}
// // // //                         numberOfLines={1}
// // // //                       >
// // // //                         {tutor.institute || "Institute unavailable"}
// // // //                       </Text>

// // // //                       <Text style={styles.selectedTutorRoom} numberOfLines={1}>
// // // //                         {tutor.lt_room_name || "LT Room"} • Remaining:{" "}
// // // //                         {tutor.lt_remaining_capacity}
// // // //                       </Text>
// // // //                     </View>

// // // //                     <TouchableOpacity
// // // //                       disabled={requestLoading}
// // // //                       onPress={() => toggleTutorSelection(tutor)}
// // // //                       style={styles.removeTutorButton}
// // // //                     >
// // // //                       <Icon name="close" size={18} color="#64748B" />
// // // //                     </TouchableOpacity>
// // // //                   </View>
// // // //                 ))}
// // // //               </View>

// // // //               {/* SELECTED SLOT */}
// // // //               <View style={styles.summaryCard}>
// // // //                 <Text style={styles.summaryTitle}>Selected Slot</Text>

// // // //                 <View style={styles.summaryRow}>
// // // //                   <Icon name="event" size={16} color={PRIMARY_COLOR} />
// // // //                   <Text style={styles.summaryText}>{selectedRequestDay}</Text>
// // // //                 </View>

// // // //                 <View style={styles.summaryRow}>
// // // //                   <Icon name="schedule" size={16} color={PRIMARY_COLOR} />
// // // //                   <Text style={styles.summaryText}>{selectedRequestTime}</Text>
// // // //                 </View>

// // // //                 <View style={styles.summaryModeRow}>
// // // //                   <Icon name="home" size={16} color={PRIMARY_COLOR} />
// // // //                   <Text style={styles.summaryModeText}>
// // // //                     Student will visit the tutor's location
// // // //                   </Text>
// // // //                 </View>

// // // //                 <View style={styles.summaryModeRow}>
// // // //                   <Icon name="meeting-room" size={16} color={PRIMARY_COLOR} />
// // // //                   <Text style={styles.summaryModeText}>
// // // //                     LT room availability confirmed
// // // //                   </Text>
// // // //                 </View>
// // // //               </View>

// // // //               {/* INFO */}
// // // //               <View style={styles.infoNotice}>
// // // //                 <Icon name="info-outline" size={18} color={PRIMARY_COLOR} />
// // // //                 <Text style={styles.infoNoticeText}>
// // // //                   The first selected tutor will receive your request first. If
// // // //                   the tutor does not accept within 2 minutes, the request can
// // // //                   move to the next selected tutor.
// // // //                 </Text>
// // // //               </View>

// // // //               {/* ===================================== */}
// // // //               {/* LEARNING MODE */}
// // // //               {/* ===================================== */}

// // // //               {/* <Text style={styles.fieldLabel}>Learning Mode</Text>

// // // //               <View style={styles.segmentedControl}>
// // // //                 <TouchableOpacity
// // // //                   style={[
// // // //                     styles.segmentButton,
// // // //                     learningMode === "FullTime" && styles.segmentButtonActive,
// // // //                   ]}
// // // //                   onPress={() => setLearningMode("FullTime")}
// // // //                   disabled={requestLoading}
// // // //                 >
// // // //                   <Text
// // // //                     style={[
// // // //                       styles.segmentText,
// // // //                       learningMode === "FullTime" && styles.segmentTextActive,
// // // //                     ]}
// // // //                   >
// // // //                     Full Time
// // // //                   </Text>
// // // //                 </TouchableOpacity>

// // // //                 <TouchableOpacity
// // // //                   style={[
// // // //                     styles.segmentButton,
// // // //                     learningMode === "SpecificTime" &&
// // // //                       styles.segmentButtonActive,
// // // //                   ]}
// // // //                   onPress={() => setLearningMode("SpecificTime")}
// // // //                   disabled={requestLoading}
// // // //                 >
// // // //                   <Text
// // // //                     style={[
// // // //                       styles.segmentText,
// // // //                       learningMode === "SpecificTime" &&
// // // //                         styles.segmentTextActive,
// // // //                     ]}
// // // //                   >
// // // //                     Specific Time
// // // //                   </Text>
// // // //                 </TouchableOpacity>
// // // //               </View> */}

// // // //               {/* DURATION */}
// // // //               {/* {learningMode === "SpecificTime" && (
// // // //                 <View style={styles.durationSection}>
// // // //                   <Text style={styles.fieldLabel}>Duration Value</Text>

// // // //                   <View style={styles.textInputWrapper}>
// // // //                     <Icon
// // // //                       name="timer"
// // // //                       size={18}
// // // //                       color="#94A3B8"
// // // //                       style={{ marginRight: 8 }}
// // // //                     />

// // // //                     <TextInput
// // // //                       placeholder="e.g. 4"
// // // //                       placeholderTextColor="#94A3B8"
// // // //                       keyboardType="numeric"
// // // //                       value={learningDuration}
// // // //                       onChangeText={setLearningDuration}
// // // //                       style={styles.modalTextInput}
// // // //                       editable={!requestLoading}
// // // //                     />
// // // //                   </View>

// // // //                   <Text style={[styles.fieldLabel, { marginTop: 14 }]}>
// // // //                     Duration Unit
// // // //                   </Text>

// // // //                   <View style={styles.unitChipContainer}>
// // // //                     {DURATION_UNITS.map((unit) => {
// // // //                       const isSelected = learningDurationUnit === unit;

// // // //                       return (
// // // //                         <TouchableOpacity
// // // //                           key={unit}
// // // //                           style={[
// // // //                             styles.unitChip,
// // // //                             isSelected && styles.unitChipSelected,
// // // //                           ]}
// // // //                           onPress={() => setLearningDurationUnit(unit)}
// // // //                           disabled={requestLoading}
// // // //                         >
// // // //                           <Text
// // // //                             style={[
// // // //                               styles.unitChipText,
// // // //                               isSelected && styles.unitChipTextSelected,
// // // //                             ]}
// // // //                           >
// // // //                             {unit}
// // // //                           </Text>
// // // //                         </TouchableOpacity>
// // // //                       );
// // // //                     })}
// // // //                   </View>
// // // //                 </View>
// // // //               )} */}

// // // //               <Text style={styles.fieldLabel}>Enrolled course plan</Text>
// // // //               <Text style={{ color: "#64748B", fontSize: 13, marginBottom: 12 }}>
// // // //                 {planType === "Accelerated" ? "Fast track" : "Normal"}: {planWeeks} weeks · {planClassesPerWeek} class(es) per week · 16 classes total. The saved plan will be used. Matching weekly availability is required.
// // // //               </Text>

// // // //               {/* MODAL ACTIONS */}
// // // //               <View style={styles.modalActions}>
// // // //                 <TouchableOpacity
// // // //                   disabled={requestLoading}
// // // //                   style={[
// // // //                     styles.submitButton,
// // // //                     requestLoading && styles.disabledButton,
// // // //                   ]}
// // // //                   onPress={sendRequest}
// // // //                 >
// // // //                   {requestLoading ? (
// // // //                     <ActivityIndicator size="small" color="#FFFFFF" />
// // // //                   ) : (
// // // //                     <>
// // // //                       <Icon
// // // //                         name="send"
// // // //                         size={17}
// // // //                         color="#FFFFFF"
// // // //                         style={{ marginRight: 7 }}
// // // //                       />
// // // //                       <Text style={styles.submitButtonText}>
// // // //                         Send Request to {selectedTutors.length} Tutor
// // // //                         {selectedTutors.length === 1 ? "" : "s"}
// // // //                       </Text>
// // // //                     </>
// // // //                   )}
// // // //                 </TouchableOpacity>

// // // //                 <TouchableOpacity
// // // //                   disabled={requestLoading}
// // // //                   style={styles.cancelButton}
// // // //                   onPress={closeRequestModal}
// // // //                 >
// // // //                   <Text style={styles.cancelButtonText}>Cancel</Text>
// // // //                 </TouchableOpacity>
// // // //               </View>
// // // //             </ScrollView>
// // // //           </View>
// // // //         </View>
// // // //       </Modal>
// // // //     </SafeAreaView>
// // // //   );
// // // // };

// // // // // ======================================================
// // // // // STYLES
// // // // // ======================================================

// // // // const styles = StyleSheet.create({
// // // //   container: {
// // // //     flex: 1,
// // // //     backgroundColor: "#F8FAFC",
// // // //   },

// // // //   // TOP BAR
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

// // // //   titleContainer: {
// // // //     alignItems: "center",
// // // //     flex: 1,
// // // //   },

// // // //   headerSubtitle: {
// // // //     fontSize: 10,
// // // //     fontWeight: "700",
// // // //     color: PRIMARY_COLOR,
// // // //     textTransform: "uppercase",
// // // //     letterSpacing: 0.6,
// // // //   },

// // // //   headerTitle: {
// // // //     fontSize: 16,
// // // //     fontWeight: "700",
// // // //     color: "#0F172A",
// // // //     marginTop: 2,
// // // //   },

// // // //   // MODE INFORMATION
// // // //   modeInformation: {
// // // //     marginHorizontal: 16,
// // // //     marginTop: 12,
// // // //     padding: 11,
// // // //     borderRadius: 12,
// // // //     backgroundColor: "#F0FDFA",
// // // //     borderWidth: 1,
// // // //     borderColor: "#CCFBF1",
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //   },

// // // //   modeInformationIcon: {
// // // //     width: 34,
// // // //     height: 34,
// // // //     borderRadius: 17,
// // // //     backgroundColor: "#FFFFFF",
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //   },

// // // //   modeInformationTextContainer: {
// // // //     flex: 1,
// // // //     marginLeft: 9,
// // // //   },

// // // //   modeInformationTitle: {
// // // //     fontSize: 12,
// // // //     fontWeight: "700",
// // // //     color: "#115E59",
// // // //   },

// // // //   modeInformationText: {
// // // //     fontSize: 11,
// // // //     color: "#0F766E",
// // // //     marginTop: 2,
// // // //     lineHeight: 16,
// // // //   },

// // // //   // SEARCH
// // // //   searchSection: {
// // // //     paddingHorizontal: 16,
// // // //     paddingTop: 12,
// // // //     paddingBottom: 8,
// // // //   },

// // // //   searchInputContainer: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     backgroundColor: "#FFFFFF",
// // // //     borderRadius: 12,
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

// // // //   // SORT
// // // //   sortSection: {
// // // //     paddingHorizontal: 16,
// // // //     paddingBottom: 12,
// // // //     paddingTop: 4,
// // // //     backgroundColor: "#F8FAFC",
// // // //   },

// // // //   sortLabel: {
// // // //     fontSize: 13,
// // // //     fontWeight: "700",
// // // //     color: "#334155",
// // // //     marginBottom: 8,
// // // //   },

// // // //   sortButtonsRow: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     justifyContent: "space-between",
// // // //   },

// // // //   sortButton: {
// // // //     flex: 1,
// // // //     height: 38,
// // // //     borderRadius: 20,
// // // //     borderWidth: 1,
// // // //     borderColor: "#CBD5E1",
// // // //     backgroundColor: "#F1F5F9",
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //     marginHorizontal: 3,
// // // //   },

// // // //   sortButtonActive: {
// // // //     backgroundColor: PRIMARY_COLOR,
// // // //     borderColor: PRIMARY_COLOR,
// // // //   },

// // // //   sortButtonText: {
// // // //     fontSize: 12,
// // // //     fontWeight: "600",
// // // //     color: "#475569",
// // // //   },

// // // //   sortButtonTextActive: {
// // // //     color: "#FFFFFF",
// // // //     fontWeight: "700",
// // // //   },

// // // //   // SELECTION BAR
// // // //   selectionBar: {
// // // //     marginHorizontal: 16,
// // // //     marginBottom: 10,
// // // //     paddingHorizontal: 10,
// // // //     paddingVertical: 10,
// // // //     borderRadius: 12,
// // // //     backgroundColor: "#FFFFFF",
// // // //     borderWidth: 1,
// // // //     borderColor: "#D1FAE5",
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     justifyContent: "space-between",
// // // //   },

// // // //   selectionInfo: {
// // // //     flex: 1,
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //   },

// // // //   selectionCountCircle: {
// // // //     width: 34,
// // // //     height: 34,
// // // //     borderRadius: 17,
// // // //     backgroundColor: PRIMARY_COLOR,
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //   },

// // // //   selectionCountText: {
// // // //     color: "#FFFFFF",
// // // //     fontSize: 14,
// // // //     fontWeight: "700",
// // // //   },

// // // //   selectionTextContainer: {
// // // //     flex: 1,
// // // //     marginLeft: 9,
// // // //   },

// // // //   selectionTitle: {
// // // //     fontSize: 13,
// // // //     fontWeight: "700",
// // // //     color: "#0F172A",
// // // //   },

// // // //   selectionSubtitle: {
// // // //     fontSize: 11,
// // // //     color: "#64748B",
// // // //     marginTop: 2,
// // // //   },

// // // //   selectionActions: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     marginLeft: 8,
// // // //   },

// // // //   clearButton: {
// // // //     width: 36,
// // // //     height: 36,
// // // //     borderRadius: 18,
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //     backgroundColor: "#F1F5F9",
// // // //     marginRight: 6,
// // // //   },

// // // //   continueButton: {
// // // //     height: 36,
// // // //     paddingHorizontal: 12,
// // // //     borderRadius: 9,
// // // //     backgroundColor: PRIMARY_COLOR,
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //   },

// // // //   continueButtonText: {
// // // //     color: "#FFFFFF",
// // // //     fontSize: 12,
// // // //     fontWeight: "700",
// // // //     marginRight: 5,
// // // //   },

// // // //   // LOADING
// // // //   centerContainer: {
// // // //     flex: 1,
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //     padding: 24,
// // // //   },

// // // //   loadingText: {
// // // //     marginTop: 12,
// // // //     color: "#64748B",
// // // //     fontSize: 14,
// // // //     fontWeight: "500",
// // // //   },

// // // //   // LIST
// // // //   listContent: {
// // // //     paddingHorizontal: 16,
// // // //     paddingBottom: 40,
// // // //   },

// // // //   listContentWithSelection: {
// // // //     paddingBottom: 60,
// // // //   },

// // // //   // CARD
// // // //   card: {
// // // //     backgroundColor: "#FFFFFF",
// // // //     borderRadius: 16,
// // // //     padding: 16,
// // // //     marginBottom: 16,
// // // //     borderWidth: 1,
// // // //     borderColor: "#E2E8F0",
// // // //     shadowColor: "#0F172A",
// // // //     shadowOffset: { width: 0, height: 2 },
// // // //     shadowOpacity: 0.04,
// // // //     shadowRadius: 8,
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

// // // //   avatarContainer: {
// // // //     width: 44,
// // // //     height: 44,
// // // //     borderRadius: 22,
// // // //     backgroundColor: "#EFF6FF",
// // // //     borderWidth: 1,
// // // //     borderColor: "#DBEAFE",
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //   },

// // // //   avatarText: {
// // // //     fontSize: 18,
// // // //     fontWeight: "700",
// // // //     color: PRIMARY_COLOR,
// // // //   },

// // // //   headerInfo: {
// // // //     flex: 1,
// // // //     marginLeft: 12,
// // // //     marginRight: 8,
// // // //   },

// // // //   tutorName: {
// // // //     fontSize: 16,
// // // //     fontWeight: "700",
// // // //     color: "#0F172A",
// // // //   },

// // // //   ratingRow: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     marginTop: 2,
// // // //   },

// // // //   ratingVal: {
// // // //     fontSize: 13,
// // // //     fontWeight: "700",
// // // //     color: "#0F172A",
// // // //     marginLeft: 4,
// // // //   },

// // // //   reviewCount: {
// // // //     fontSize: 13,
// // // //     color: "#64748B",
// // // //     marginLeft: 4,
// // // //   },

// // // //   // CHECKBOX
// // // //   checkbox: {
// // // //     width: 26,
// // // //     height: 26,
// // // //     borderRadius: 13,
// // // //     borderWidth: 2,
// // // //     borderColor: "#CBD5E1",
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //   },

// // // //   checkboxSelected: {
// // // //     backgroundColor: PRIMARY_COLOR,
// // // //     borderColor: PRIMARY_COLOR,
// // // //   },

// // // //   // TUTOR INFO
// // // //   tutorInfoRow: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     marginTop: 12,
// // // //     paddingTop: 10,
// // // //     borderTopWidth: 1,
// // // //     borderTopColor: "#F1F5F9",
// // // //   },

// // // //   infoItem: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     flex: 1,
// // // //     marginRight: 8,
// // // //   },

// // // //   infoText: {
// // // //     flex: 1,
// // // //     fontSize: 12,
// // // //     color: "#475569",
// // // //     marginLeft: 5,
// // // //   },

// // // //   // LAB / LANGUAGES / PREVIOUS TEACHERS
// // // //   labRow: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     marginTop: 10,
// // // //   },

// // // //   labText: {
// // // //     fontSize: 12,
// // // //     fontWeight: "600",
// // // //     marginLeft: 6,
// // // //   },

// // // //   chipsSection: {
// // // //     marginTop: 10,
// // // //   },

// // // //   chipsLabel: {
// // // //     fontSize: 11,
// // // //     fontWeight: "700",
// // // //     color: "#64748B",
// // // //     textTransform: "uppercase",
// // // //     marginBottom: 5,
// // // //   },

// // // //   chipsWrap: {
// // // //     flexDirection: "row",
// // // //     flexWrap: "wrap",
// // // //   },

// // // //   languageChip: {
// // // //     backgroundColor: "#EFF6FF",
// // // //     borderWidth: 1,
// // // //     borderColor: "#DBEAFE",
// // // //     borderRadius: 8,
// // // //     paddingHorizontal: 8,
// // // //     paddingVertical: 4,
// // // //     marginRight: 6,
// // // //     marginBottom: 6,
// // // //   },

// // // //   languageChipText: {
// // // //     fontSize: 11,
// // // //     fontWeight: "600",
// // // //     color: "#1D4ED8",
// // // //   },

// // // //   previousTeacherRow: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     marginTop: 3,
// // // //   },

// // // //   previousTeacherText: {
// // // //     flex: 1,
// // // //     fontSize: 12,
// // // //     color: "#475569",
// // // //     marginLeft: 5,
// // // //   },

// // // //   moreText: {
// // // //     fontSize: 11,
// // // //     color: "#94A3B8",
// // // //     marginTop: 3,
// // // //   },

// // // //   // FEE
// // // //   feeRow: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     marginTop: 10,
// // // //   },

// // // //   feeText: {
// // // //     fontSize: 13,
// // // //     fontWeight: "700",
// // // //     color: PRIMARY_COLOR,
// // // //     marginLeft: 6,
// // // //   },

// // // //   // LOCATION
// // // //   locationContainer: {
// // // //     marginTop: 9,
// // // //     paddingTop: 9,
// // // //     borderTopWidth: 1,
// // // //     borderTopColor: "#F1F5F9",
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     justifyContent: "space-between",
// // // //   },

// // // //   metaRow: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     flex: 1,
// // // //     marginRight: 8,
// // // //   },

// // // //   metaText: {
// // // //     flex: 1,
// // // //     fontSize: 12,
// // // //     color: "#475569",
// // // //     marginLeft: 6,
// // // //   },

// // // //   modeBadge: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     paddingHorizontal: 8,
// // // //     paddingVertical: 5,
// // // //     borderRadius: 8,
// // // //     backgroundColor: "#F0FDFA",
// // // //     borderWidth: 1,
// // // //     borderColor: "#CCFBF1",
// // // //   },

// // // //   modeBadgeText: {
// // // //     fontSize: 10,
// // // //     fontWeight: "700",
// // // //     color: "#0F766E",
// // // //     marginLeft: 4,
// // // //   },

// // // //   // LT ROOM
// // // //   ltRoomCard: {
// // // //     marginTop: 12,
// // // //     padding: 12,
// // // //     borderRadius: 12,
// // // //     backgroundColor: "#F8FAFC",
// // // //     borderWidth: 1,
// // // //     borderColor: "#E2E8F0",
// // // //   },

// // // //   ltRoomHeader: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     justifyContent: "space-between",
// // // //   },

// // // //   ltRoomTitleRow: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     flex: 1,
// // // //   },

// // // //   ltRoomTitle: {
// // // //     fontSize: 13,
// // // //     fontWeight: "700",
// // // //     color: "#0F172A",
// // // //     marginLeft: 7,
// // // //   },

// // // //   ltAvailableBadge: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     paddingHorizontal: 7,
// // // //     paddingVertical: 4,
// // // //     borderRadius: 7,
// // // //     backgroundColor: "#DCFCE7",
// // // //   },

// // // //   ltAvailableDot: {
// // // //     width: 6,
// // // //     height: 6,
// // // //     borderRadius: 3,
// // // //     backgroundColor: "#16A34A",
// // // //     marginRight: 5,
// // // //   },

// // // //   ltAvailableText: {
// // // //     fontSize: 10,
// // // //     fontWeight: "700",
// // // //     color: "#15803D",
// // // //   },

// // // //   ltRoomStats: {
// // // //     flexDirection: "row",
// // // //     flexWrap: "wrap",
// // // //     marginTop: 9,
// // // //   },

// // // //   ltRoomStat: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     marginRight: 12,
// // // //     marginTop: 4,
// // // //   },

// // // //   ltRoomStatText: {
// // // //     fontSize: 11,
// // // //     color: "#64748B",
// // // //     marginLeft: 4,
// // // //   },

// // // //   ltRoomRemainingText: {
// // // //     fontSize: 11,
// // // //     fontWeight: "700",
// // // //     color: PRIMARY_COLOR,
// // // //     marginLeft: 4,
// // // //   },

// // // //   // SLOT
// // // //   slotCardAvailable: {
// // // //     borderRadius: 12,
// // // //     padding: 12,
// // // //     marginTop: 12,
// // // //     backgroundColor: "#F0FDF4",
// // // //     borderWidth: 1,
// // // //     borderColor: "#DCFCE7",
// // // //   },

// // // //   slotHeaderRow: {
// // // //     flexDirection: "row",
// // // //     justifyContent: "space-between",
// // // //     alignItems: "center",
// // // //   },

// // // //   statusBadge: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     paddingHorizontal: 8,
// // // //     paddingVertical: 4,
// // // //     borderRadius: 6,
// // // //     backgroundColor: "#DCFCE7",
// // // //   },

// // // //   statusDot: {
// // // //     width: 6,
// // // //     height: 6,
// // // //     borderRadius: 3,
// // // //     marginRight: 6,
// // // //     backgroundColor: "#16A34A",
// // // //   },

// // // //   statusText: {
// // // //     fontSize: 12,
// // // //     fontWeight: "600",
// // // //     color: "#15803D",
// // // //   },

// // // //   slotDetailGrid: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     marginTop: 8,
// // // //   },

// // // //   slotDetailItem: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     marginRight: 16,
// // // //   },

// // // //   slotDetailText: {
// // // //     fontSize: 13,
// // // //     fontWeight: "600",
// // // //     color: "#334155",
// // // //     marginLeft: 6,
// // // //   },

// // // //   availabilityMessage: {
// // // //     fontSize: 11,
// // // //     color: "#15803D",
// // // //     marginTop: 8,
// // // //     lineHeight: 16,
// // // //   },

// // // //   // REQUEST BUTTON
// // // //   requestButton: {
// // // //     backgroundColor: PRIMARY_COLOR,
// // // //     borderRadius: 10,
// // // //     height: 44,
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //     marginTop: 14,
// // // //   },

// // // //   requestButtonSelected: {
// // // //     backgroundColor: "#15803D",
// // // //   },

// // // //   requestButtonText: {
// // // //     color: "#FFFFFF",
// // // //     fontSize: 14,
// // // //     fontWeight: "600",
// // // //     marginLeft: 6,
// // // //   },

// // // //   // EMPTY
// // // //   emptyContainer: {
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //     paddingVertical: 48,
// // // //     paddingHorizontal: 24,
// // // //   },

// // // //   emptyIconCircle: {
// // // //     width: 64,
// // // //     height: 64,
// // // //     borderRadius: 32,
// // // //     backgroundColor: "#F1F5F9",
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //     marginBottom: 12,
// // // //   },

// // // //   emptyTitle: {
// // // //     fontSize: 16,
// // // //     fontWeight: "700",
// // // //     color: "#0F172A",
// // // //   },

// // // //   emptySubtext: {
// // // //     fontSize: 13,
// // // //     color: "#64748B",
// // // //     textAlign: "center",
// // // //     marginTop: 4,
// // // //     lineHeight: 18,
// // // //   },

// // // //   // MODAL
// // // //   modalOverlay: {
// // // //     flex: 1,
// // // //     backgroundColor: "rgba(15, 23, 42, 0.5)",
// // // //     justifyContent: "center",
// // // //     padding: 20,
// // // //   },

// // // //   modalCard: {
// // // //     backgroundColor: "#FFFFFF",
// // // //     borderRadius: 20,
// // // //     maxHeight: "88%",
// // // //     shadowColor: "#000",
// // // //     shadowOffset: { width: 0, height: 10 },
// // // //     shadowOpacity: 0.15,
// // // //     shadowRadius: 20,
// // // //     elevation: 10,
// // // //     overflow: "hidden",
// // // //   },

// // // //   modalHeader: {
// // // //     flexDirection: "row",
// // // //     justifyContent: "space-between",
// // // //     alignItems: "center",
// // // //     paddingHorizontal: 20,
// // // //     paddingVertical: 16,
// // // //     borderBottomWidth: 1,
// // // //     borderBottomColor: "#F1F5F9",
// // // //   },

// // // //   modalHeaderTextContainer: {
// // // //     flex: 1,
// // // //   },

// // // //   modalHeaderTitle: {
// // // //     fontSize: 18,
// // // //     fontWeight: "700",
// // // //     color: "#0F172A",
// // // //   },

// // // //   modalHeaderSubtitle: {
// // // //     fontSize: 12,
// // // //     color: "#64748B",
// // // //     marginTop: 2,
// // // //   },

// // // //   modalCloseButton: {
// // // //     padding: 4,
// // // //   },

// // // //   modalBody: {
// // // //     padding: 20,
// // // //   },

// // // //   // SELECTED TUTORS
// // // //   selectedTutorsContainer: {
// // // //     marginBottom: 16,
// // // //   },

// // // //   selectedTutorRow: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     backgroundColor: "#F8FAFC",
// // // //     borderWidth: 1,
// // // //     borderColor: "#E2E8F0",
// // // //     borderRadius: 10,
// // // //     padding: 9,
// // // //     marginBottom: 7,
// // // //   },

// // // //   selectedTutorAvatar: {
// // // //     width: 34,
// // // //     height: 34,
// // // //     borderRadius: 17,
// // // //     backgroundColor: "#EFF6FF",
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //   },

// // // //   selectedTutorAvatarText: {
// // // //     fontSize: 14,
// // // //     fontWeight: "700",
// // // //     color: PRIMARY_COLOR,
// // // //   },

// // // //   selectedTutorInfo: {
// // // //     flex: 1,
// // // //     marginLeft: 9,
// // // //   },

// // // //   selectedTutorName: {
// // // //     fontSize: 13,
// // // //     fontWeight: "700",
// // // //     color: "#0F172A",
// // // //   },

// // // //   selectedTutorDetails: {
// // // //     fontSize: 11,
// // // //     color: "#64748B",
// // // //     marginTop: 2,
// // // //   },

// // // //   selectedTutorRoom: {
// // // //     fontSize: 10,
// // // //     fontWeight: "600",
// // // //     color: PRIMARY_COLOR,
// // // //     marginTop: 2,
// // // //   },

// // // //   removeTutorButton: {
// // // //     width: 32,
// // // //     height: 32,
// // // //     borderRadius: 16,
// // // //     backgroundColor: "#E2E8F0",
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //   },

// // // //   // SUMMARY
// // // //   summaryCard: {
// // // //     backgroundColor: "#F8FAFC",
// // // //     borderRadius: 12,
// // // //     padding: 12,
// // // //     borderWidth: 1,
// // // //     borderColor: "#E2E8F0",
// // // //     marginBottom: 16,
// // // //   },

// // // //   summaryTitle: {
// // // //     fontSize: 12,
// // // //     fontWeight: "700",
// // // //     color: "#64748B",
// // // //     textTransform: "uppercase",
// // // //     marginBottom: 8,
// // // //   },

// // // //   summaryRow: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     marginBottom: 4,
// // // //   },

// // // //   summaryText: {
// // // //     fontSize: 13,
// // // //     fontWeight: "600",
// // // //     color: "#0F172A",
// // // //     marginLeft: 8,
// // // //   },

// // // //   summaryModeRow: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     marginTop: 6,
// // // //     paddingTop: 7,
// // // //     borderTopWidth: 1,
// // // //     borderTopColor: "#E2E8F0",
// // // //   },

// // // //   summaryModeText: {
// // // //     flex: 1,
// // // //     fontSize: 12,
// // // //     fontWeight: "600",
// // // //     color: "#0F766E",
// // // //     marginLeft: 8,
// // // //   },

// // // //   // INFO NOTICE
// // // //   infoNotice: {
// // // //     flexDirection: "row",
// // // //     alignItems: "flex-start",
// // // //     backgroundColor: "#F0FDFA",
// // // //     borderWidth: 1,
// // // //     borderColor: "#CCFBF1",
// // // //     borderRadius: 10,
// // // //     padding: 11,
// // // //     marginBottom: 16,
// // // //   },

// // // //   infoNoticeText: {
// // // //     flex: 1,
// // // //     fontSize: 12,
// // // //     lineHeight: 17,
// // // //     color: "#115E59",
// // // //     marginLeft: 8,
// // // //   },

// // // //   // FORM
// // // //   fieldLabel: {
// // // //     fontSize: 13,
// // // //     fontWeight: "600",
// // // //     color: "#334155",
// // // //     marginBottom: 8,
// // // //   },

// // // //   segmentedControl: {
// // // //     flexDirection: "row",
// // // //     backgroundColor: "#F1F5F9",
// // // //     borderRadius: 10,
// // // //     padding: 3,
// // // //     marginBottom: 16,
// // // //   },

// // // //   segmentButton: {
// // // //     flex: 1,
// // // //     paddingVertical: 10,
// // // //     alignItems: "center",
// // // //     borderRadius: 8,
// // // //   },

// // // //   segmentButtonActive: {
// // // //     backgroundColor: "#FFFFFF",
// // // //     shadowColor: "#000",
// // // //     shadowOffset: { width: 0, height: 1 },
// // // //     shadowOpacity: 0.08,
// // // //     shadowRadius: 2,
// // // //     elevation: 1,
// // // //   },

// // // //   segmentText: {
// // // //     fontSize: 13,
// // // //     fontWeight: "600",
// // // //     color: "#64748B",
// // // //   },

// // // //   segmentTextActive: {
// // // //     color: PRIMARY_COLOR,
// // // //   },

// // // //   // DURATION
// // // //   durationSection: {
// // // //     marginBottom: 16,
// // // //   },

// // // //   textInputWrapper: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     borderWidth: 1,
// // // //     borderColor: "#CBD5E1",
// // // //     borderRadius: 10,
// // // //     paddingHorizontal: 12,
// // // //     height: 44,
// // // //   },

// // // //   modalTextInput: {
// // // //     flex: 1,
// // // //     fontSize: 14,
// // // //     color: "#0F172A",
// // // //   },

// // // //   unitChipContainer: {
// // // //     flexDirection: "row",
// // // //     justifyContent: "space-between",
// // // //   },

// // // //   unitChip: {
// // // //     flex: 1,
// // // //     paddingVertical: 10,
// // // //     alignItems: "center",
// // // //     borderRadius: 8,
// // // //     borderWidth: 1,
// // // //     borderColor: "#E2E8F0",
// // // //     backgroundColor: "#F8FAFC",
// // // //     marginHorizontal: 3,
// // // //   },

// // // //   unitChipSelected: {
// // // //     borderColor: PRIMARY_COLOR,
// // // //     backgroundColor: "#EFF6FF",
// // // //   },

// // // //   unitChipText: {
// // // //     fontSize: 12,
// // // //     fontWeight: "600",
// // // //     color: "#64748B",
// // // //   },

// // // //   unitChipTextSelected: {
// // // //     color: PRIMARY_COLOR,
// // // //   },

// // // //   // MODAL ACTIONS
// // // //   modalActions: {
// // // //     marginTop: 8,
// // // //   },

// // // //   submitButton: {
// // // //     backgroundColor: PRIMARY_COLOR,
// // // //     borderRadius: 10,
// // // //     minHeight: 46,
// // // //     paddingHorizontal: 12,
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //   },

// // // //   submitButtonText: {
// // // //     color: "#FFFFFF",
// // // //     fontSize: 14,
// // // //     fontWeight: "600",
// // // //   },

// // // //   disabledButton: {
// // // //     opacity: 0.6,
// // // //   },

// // // //   cancelButton: {
// // // //     height: 40,
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //     marginTop: 6,
// // // //   },

// // // //   cancelButtonText: {
// // // //     color: "#64748B",
// // // //     fontSize: 14,
// // // //     fontWeight: "600",
// // // //   },
// // // // });

// // // // export default StudentFindTutorNonVisiting;

















































// // // // // import React, { useEffect, useRef, useState } from "react";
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

// // // // // const PRIMARY_COLOR = colors?.primary || "#249688";

// // // // // const DURATION_UNITS = ["Days", "Weeks", "Months"];

// // // // // // Backend accepts: institute | feedback | grade | fee
// // // // // const SORT_OPTIONS = [
// // // // //   { key: "institute", label: "Institute" },
// // // // //   { key: "feedback", label: "Feedback" },
// // // // //   { key: "grade", label: "Grade" },
// // // // //   { key: "fee", label: "Payment" },
// // // // // ];

// // // // // const DEFAULT_EMPTY_MESSAGE =
// // // // //   "No approved Non-Visiting tutors have an available common slot and LT room for this course.";

// // // // // // ======================================================
// // // // // // HELPERS
// // // // // // ======================================================

// // // // // const toNumber = (value, fallback = 0) => {
// // // // //   const n = Number(value);
// // // // //   return Number.isFinite(n) ? n : fallback;
// // // // // };

// // // // // const parseBoolean = (value) => {
// // // // //   if (value === true || value === 1) return true;
// // // // //   if (value === false || value === 0) return false;
// // // // //   if (typeof value === "string") {
// // // // //     const v = value.trim().toLowerCase();
// // // // //     if (v === "true" || v === "1" || v === "yes") return true;
// // // // //     if (v === "false" || v === "0" || v === "no") return false;
// // // // //   }
// // // // //   return null; // unknown / not provided
// // // // // };

// // // // // const StudentFindTutorNonVisiting = ({ navigation, route }) => {
// // // // //   const { courseId, courseName } = route.params || {};

// // // // //   // ======================================================
// // // // //   // STATE
// // // // //   // ======================================================

// // // // //   const [tutorsData, setTutorsData] = useState([]);
// // // // //   const [loading, setLoading] = useState(true);
// // // // //   const [search, setSearch] = useState("");
// // // // //   const [sortBy, setSortBy] = useState("feedback");
// // // // //   const [emptyMessage, setEmptyMessage] = useState("");

// // // // //   const [selectedTutors, setSelectedTutors] = useState([]);
// // // // //   const [selectedRequestDay, setSelectedRequestDay] = useState("");
// // // // //   const [selectedRequestTime, setSelectedRequestTime] = useState("");

// // // // //   const [requestModal, setRequestModal] = useState(false);
// // // // //   const [learningMode, setLearningMode] = useState("FullTime");
// // // // //   const [learningDuration, setLearningDuration] = useState("");
// // // // //   const [learningDurationUnit, setLearningDurationUnit] = useState("Weeks");

// // // // //   // =====================================
// // // // //   // ACCELERATED COURSE PLAN
// // // // //   // =====================================
// // // // //   const [planType, setPlanType] = useState("Normal");
// // // // //   const [requestedDurationWeeks, setRequestedDurationWeeks] = useState("");
// // // // //   const [requestedClassesPerWeek, setRequestedClassesPerWeek] = useState("");
// // // // //   const [planStartDate, setPlanStartDate] = useState("");
// // // // //   const [requestLoading, setRequestLoading] = useState(false);

// // // // //   // Prevents an older response from overwriting a newer one
// // // // //   const fetchIdRef = useRef(0);

// // // // //   // ======================================================
// // // // //   // FETCH TUTORS
// // // // //   // ======================================================

// // // // //   useEffect(() => {
// // // // //     fetchTutors(sortBy);
// // // // //     // eslint-disable-next-line react-hooks/exhaustive-deps
// // // // //   }, [sortBy]);

// // // // //   const fetchTutors = async (selectedSort = "feedback") => {
// // // // //     const myFetchId = ++fetchIdRef.current;
// // // // //     const isLatest = () => myFetchId === fetchIdRef.current;

// // // // //     try {
// // // // //       setLoading(true);

// // // // //       if (!courseId) {
// // // // //         Alert.alert("Error", "Course information is missing.");
// // // // //         navigation.goBack();
// // // // //         return;
// // // // //       }

// // // // //       const token = await AsyncStorage.getItem("token");

// // // // //       if (!token) {
// // // // //         Alert.alert(
// // // // //           "Authentication Error",
// // // // //           "Your login session has expired. Please login again."
// // // // //         );
// // // // //         setTutorsData([]);
// // // // //         return;
// // // // //       }

// // // // //       // Backend only needs courseId + sortBy
// // // // //       const url =
// // // // //         `${BASE_URL}/Student/search-non-visiting-tutors` +
// // // // //         `?courseId=${encodeURIComponent(courseId)}` +
// // // // //         `&sortBy=${encodeURIComponent(selectedSort)}`;

// // // // //       console.log("SEARCH NON-VISITING TUTORS:", url);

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
// // // // //       } catch (error) {
// // // // //         console.log("JSON PARSE ERROR:", error);
// // // // //         data = { message: responseText || "Invalid server response." };
// // // // //       }

// // // // //       console.log("NON-VISITING SEARCH STATUS:", response.status);

// // // // //       // Ignore outdated responses
// // // // //       if (!isLatest()) {
// // // // //         return;
// // // // //       }

// // // // //       // ---------------- SUCCESS ----------------
// // // // //       if (response.ok) {
// // // // //         setTutorsData(Array.isArray(data?.tutors) ? data.tutors : []);
// // // // //         setEmptyMessage("");
// // // // //         return;
// // // // //       }

// // // // //       // ---------------- ERRORS ----------------
// // // // //       setTutorsData([]);

// // // // //       // 401: student / token problem
// // // // //       if (response.status === 401) {
// // // // //         setEmptyMessage("");
// // // // //         Alert.alert(
// // // // //           "Authentication Error",
// // // // //           data?.message || "Your login session has expired. Please login again."
// // // // //         );
// // // // //         return;
// // // // //       }

// // // // //       // 404: course not found, student has no schedules,
// // // // //       // or no tutor / LT room available. Show inside the empty state.
// // // // //       if (response.status === 404) {
// // // // //         setEmptyMessage(data?.message || DEFAULT_EMPTY_MESSAGE);
// // // // //         return;
// // // // //       }

// // // // //       // Anything else (500 etc.)
// // // // //       setEmptyMessage(
// // // // //         data?.message || "Unable to load available tutors right now."
// // // // //       );

// // // // //       Alert.alert("Error", data?.message || "Unable to load available tutors.");
// // // // //     } catch (error) {
// // // // //       console.log("FETCH NON-VISITING TUTORS ERROR:", error);

// // // // //       if (isLatest()) {
// // // // //         setTutorsData([]);
// // // // //         setEmptyMessage("Unable to connect to the server.");
// // // // //         Alert.alert("Error", "Unable to load available tutors.");
// // // // //       }
// // // // //     } finally {
// // // // //       if (isLatest()) {
// // // // //         setLoading(false);
// // // // //       }
// // // // //     }
// // // // //   };

// // // // //   // ======================================================
// // // // //   // SMALL GETTERS
// // // // //   // ======================================================

// // // // //   const getInstitute = (item) => item?.institute || "Institute unavailable";
// // // // //   const getGrade = (item) => item?.grade || "N/A";
// // // // //   const getHourlyRate = (item) => toNumber(item?.hourly_rate, 0);
// // // // //   const getRating = (item) => toNumber(item?.average_rating, 0);
// // // // //   const getReviewCount = (item) => toNumber(item?.total_reviews, 0);
// // // // //   const getRoomCapacity = (item) => toNumber(item?.lt_room_capacity, 0);
// // // // //   const getBookedCount = (item) => toNumber(item?.lt_booked_count, 0);
// // // // //   const getRemainingCapacity = (item) =>
// // // // //     toNumber(item?.lt_remaining_capacity, 0);

// // // // //   // ======================================================
// // // // //   // SELECTION HELPERS
// // // // //   // ======================================================

// // // // //   // Tutor selected at all (any slot)
// // // // //   const isTutorSelected = (tutorId) =>
// // // // //     selectedTutors.some((t) => Number(t?.tutor_id) === Number(tutorId));

// // // // //   // Exact tutor + day + time selected (used for card highlight)
// // // // //   const isSlotSelected = (item) =>
// // // // //     selectedTutors.some(
// // // // //       (t) =>
// // // // //         Number(t?.tutor_id) === Number(item?.tutor_id) &&
// // // // //         String(t?.day || "").trim() === String(item?.day || "").trim() &&
// // // // //         String(t?.time || "").trim() === String(item?.time || "").trim()
// // // // //     );

// // // // //   const clearSelectedTutors = () => {
// // // // //     if (requestLoading) return;
// // // // //     setSelectedTutors([]);
// // // // //     setSelectedRequestDay("");
// // // // //     setSelectedRequestTime("");
// // // // //   };

// // // // //   const toggleTutorSelection = (item) => {
// // // // //     const tutorId = Number(item?.tutor_id);

// // // // //     if (!tutorId) {
// // // // //       Alert.alert("Error", "Invalid tutor selected.");
// // // // //       return;
// // // // //     }

// // // // //     // ---------------- REMOVE ----------------
// // // // //     if (isSlotSelected(item)) {
// // // // //       const updatedTutors = selectedTutors.filter(
// // // // //         (t) => Number(t?.tutor_id) !== tutorId
// // // // //       );

// // // // //       setSelectedTutors(updatedTutors);

// // // // //       if (updatedTutors.length === 0) {
// // // // //         setSelectedRequestDay("");
// // // // //         setSelectedRequestTime("");
// // // // //         // Close the request modal if the last tutor was removed from it
// // // // //         setRequestModal(false);
// // // // //       }
// // // // //       return;
// // // // //     }

// // // // //     // ---------------- VALIDATE SLOT ----------------
// // // // //     if (item?.is_available !== true) {
// // // // //       Alert.alert(
// // // // //         "Tutor Unavailable",
// // // // //         item?.availability_message || "This tutor slot is not available."
// // // // //       );
// // // // //       return;
// // // // //     }

// // // // //     const itemDay = String(item?.day || "").trim();
// // // // //     const itemTime = String(item?.time || "").trim();

// // // // //     if (!itemDay || !itemTime) {
// // // // //       Alert.alert(
// // // // //         "Invalid Slot",
// // // // //         "This tutor does not have a valid available day and time."
// // // // //       );
// // // // //       return;
// // // // //     }

// // // // //     // Same tutor already selected with a different slot
// // // // //     if (isTutorSelected(tutorId)) {
// // // // //       Alert.alert(
// // // // //         "Tutor Already Selected",
// // // // //         "This tutor is already selected with another slot. Remove that selection first to choose a different slot."
// // // // //       );
// // // // //       return;
// // // // //     }

// // // // //     // All selected tutors must share the same day & time
// // // // //     if (
// // // // //       selectedTutors.length > 0 &&
// // // // //       (selectedRequestDay !== itemDay || selectedRequestTime !== itemTime)
// // // // //     ) {
// // // // //       Alert.alert(
// // // // //         "Different Time Slot",
// // // // //         `Please select tutors with the same day and time.\n\nCurrently selected:\n${selectedRequestDay} • ${selectedRequestTime}\n\nThis tutor:\n${itemDay} • ${itemTime}`
// // // // //       );
// // // // //       return;
// // // // //     }

// // // // //     // ---------------- ADD ----------------
// // // // //     const tutorObject = {
// // // // //       tutor_id: tutorId,
// // // // //       tutor_name: item?.tutor_name || "Tutor",
// // // // //       location: item?.location || "",
// // // // //       qualification: item?.qualification || "",
// // // // //       experience: item?.experience ?? "",
// // // // //       teaching_mode: item?.teaching_mode || "Non-Visiting",
// // // // //       course_id: item?.course_id ?? Number(courseId),
// // // // //       institute: item?.institute || "",
// // // // //       grade: item?.grade || "",
// // // // //       lab_completed: item?.lab_completed ?? null,
// // // // //       previous_teachers: Array.isArray(item?.previous_teachers)
// // // // //         ? item.previous_teachers
// // // // //         : [],
// // // // //       programming_languages: Array.isArray(item?.programming_languages)
// // // // //         ? item.programming_languages
// // // // //         : [],
// // // // //       hourly_rate: item?.hourly_rate ?? 0,
// // // // //       average_rating: item?.average_rating ?? 0,
// // // // //       total_reviews: item?.total_reviews ?? 0,
// // // // //       lt_room_id: item?.lt_room_id ?? null,
// // // // //       lt_room_name: item?.lt_room_name || "",
// // // // //       lt_room_capacity: item?.lt_room_capacity ?? 0,
// // // // //       lt_booked_count: item?.lt_booked_count ?? 0,
// // // // //       lt_remaining_capacity: item?.lt_remaining_capacity ?? 0,
// // // // //       day: itemDay,
// // // // //       time: itemTime,
// // // // //       is_available: true,
// // // // //       availability_message: item?.availability_message || "Available",
// // // // //     };

// // // // //     setSelectedTutors((previous) => [...previous, tutorObject]);
// // // // //     setSelectedRequestDay(itemDay);
// // // // //     setSelectedRequestTime(itemTime);
// // // // //   };

// // // // //   // ======================================================
// // // // //   // MODAL HELPERS
// // // // //   // ======================================================

// // // // //   const resetAcceleratedPlanFields = () => {
// // // // //     setPlanType("Normal");
// // // // //     setRequestedDurationWeeks("");
// // // // //     setRequestedClassesPerWeek("");
// // // // //     setPlanStartDate("");
// // // // //   };

// // // // //   const resetLearningFields = () => {
// // // // //     setLearningMode("FullTime");
// // // // //     setLearningDuration("");
// // // // //     setLearningDurationUnit("Weeks");

// // // // //     resetAcceleratedPlanFields();
// // // // //   };

// // // // //   const openRequestModal = () => {
// // // // //     if (selectedTutors.length === 0) {
// // // // //       Alert.alert("Select Tutor", "Please select at least one tutor.");
// // // // //       return;
// // // // //     }

// // // // //     if (!selectedRequestDay || !selectedRequestTime) {
// // // // //       Alert.alert("Missing Schedule", "Selected tutor schedule is missing.");
// // // // //       return;
// // // // //     }

// // // // //     resetLearningFields();
// // // // //     setRequestModal(true);
// // // // //   };

// // // // //   const closeRequestModal = () => {
// // // // //     if (requestLoading) return;

// // // // //     setRequestModal(false);
// // // // //     resetLearningFields();
// // // // //   };

// // // // //   // ======================================================
// // // // //   // SEND REQUEST
// // // // //   // ======================================================

  
// // // // // const sendRequest = async () => {
// // // // //   if (requestLoading) return;

// // // // //   try {
// // // // //     // =====================================
// // // // //     // STEP 1: BASIC VALIDATION
// // // // //     // =====================================

// // // // //     if (!selectedTutors.length) {
// // // // //       Alert.alert("Validation Error", "Please select at least one tutor.");
// // // // //       return;
// // // // //     }

// // // // //     if (!courseId) {
// // // // //       Alert.alert("Validation Error", "Course is not selected.");
// // // // //       return;
// // // // //     }

// // // // //     if (!selectedRequestDay || !selectedRequestTime) {
// // // // //       Alert.alert("Validation Error", "Please select a valid day and time.");
// // // // //       return;
// // // // //     }

// // // // //     if (!learningMode) {
// // // // //       Alert.alert("Validation Error", "Learning mode is required.");
// // // // //       return;
// // // // //     }

// // // // //     // =====================================
// // // // //     // STEP 2: LEARNING MODE VALIDATION
// // // // //     // =====================================

// // // // //     let durationValue = null;
// // // // //     let durationUnitValue = null;

// // // // //     if (learningMode === "SpecificTime") {
// // // // //       const duration = Number(learningDuration);

// // // // //       if (
// // // // //         !String(learningDuration).trim() ||
// // // // //         !Number.isFinite(duration) ||
// // // // //         duration <= 0
// // // // //       ) {
// // // // //         Alert.alert(
// // // // //           "Validation Error",
// // // // //           "Please enter a valid learning duration."
// // // // //         );
// // // // //         return;
// // // // //       }

// // // // //       if (!DURATION_UNITS.includes(learningDurationUnit)) {
// // // // //         Alert.alert("Validation Error", "Please select a valid duration unit.");
// // // // //         return;
// // // // //       }

// // // // //       durationValue = duration;
// // // // //       durationUnitValue = learningDurationUnit;
// // // // //     }

// // // // //     // =====================================
// // // // //     // STEP 3: VALIDATE TUTOR IDS
// // // // //     // =====================================

// // // // //     const tutorIds = [
// // // // //       ...new Set(
// // // // //         selectedTutors
// // // // //           .map((tutor) => Number(tutor.tutor_id))
// // // // //           .filter((id) => Number.isInteger(id) && id > 0)
// // // // //       ),
// // // // //     ];

// // // // //     if (!tutorIds.length) {
// // // // //       Alert.alert("Validation Error", "No valid tutor was selected.");
// // // // //       return;
// // // // //     }

// // // // //     // =====================================
// // // // //     // STEP 4: COURSE PLAN
// // // // //     // =====================================

// // // // //     let acceleratedDuration = null;
// // // // //     let acceleratedClassesPerWeek = null;
// // // // //     let acceleratedStartDate = null;

// // // // //     if (planType === "Accelerated") {
// // // // //       acceleratedDuration = Number(requestedDurationWeeks);

// // // // //       acceleratedClassesPerWeek = Number(
// // // // //         requestedClassesPerWeek
// // // // //       );

// // // // //       if (
// // // // //         !Number.isInteger(acceleratedDuration) ||
// // // // //         acceleratedDuration <= 0
// // // // //       ) {
// // // // //         Alert.alert(
// // // // //           "Invalid Duration",
// // // // //           "Please enter a valid course duration in weeks."
// // // // //         );
// // // // //         return;
// // // // //       }

// // // // //       if (
// // // // //         !Number.isInteger(acceleratedClassesPerWeek) ||
// // // // //         acceleratedClassesPerWeek <= 0
// // // // //       ) {
// // // // //         Alert.alert(
// // // // //           "Invalid Classes",
// // // // //           "Please enter a valid number of classes per week."
// // // // //         );
// // // // //         return;
// // // // //       }

// // // // //       // Start date is optional in the backend.
// // // // //       // If provided, validate YYYY-MM-DD.

// // // // //       const enteredDate = String(planStartDate || "").trim();

// // // // //       if (enteredDate) {
// // // // //         const dateMatch = enteredDate.match(
// // // // //           /^(\d{4})-(\d{2})-(\d{2})$/
// // // // //         );

// // // // //         if (!dateMatch) {
// // // // //           Alert.alert(
// // // // //             "Invalid Start Date",
// // // // //             "Please enter the date in YYYY-MM-DD format."
// // // // //           );
// // // // //           return;
// // // // //         }

// // // // //         const year = Number(dateMatch[1]);
// // // // //         const month = Number(dateMatch[2]);
// // // // //         const day = Number(dateMatch[3]);

// // // // //         const parsedDate = new Date(year, month - 1, day);

// // // // //         const validDate =
// // // // //           parsedDate.getFullYear() === year &&
// // // // //           parsedDate.getMonth() === month - 1 &&
// // // // //           parsedDate.getDate() === day;

// // // // //         if (!validDate) {
// // // // //           Alert.alert("Invalid Start Date", "Please enter a valid date.");
// // // // //           return;
// // // // //         }

// // // // //         const today = new Date();
// // // // //         today.setHours(0, 0, 0, 0);

// // // // //         if (parsedDate < today) {
// // // // //           Alert.alert(
// // // // //             "Invalid Start Date",
// // // // //             "Start date cannot be in the past."
// // // // //           );
// // // // //           return;
// // // // //         }

// // // // //         acceleratedStartDate = enteredDate;
// // // // //       }
// // // // //     }

// // // // //     // =====================================
// // // // //     // STEP 5: CREATE BACKEND REQUEST BODY
// // // // //     // =====================================

// // // // //     const requestBody = {
// // // // //       tutor_ids: tutorIds,

// // // // //       course_id: Number(courseId),

// // // // //       day: String(selectedRequestDay).trim(),

// // // // //       time: String(selectedRequestTime).trim(),

// // // // //       learning_mode: learningMode,

// // // // //       learning_duration: durationValue,

// // // // //       learning_duration_unit: durationUnitValue,

// // // // //       plan_type: planType,

// // // // //       requested_duration_weeks: acceleratedDuration,

// // // // //       requested_classes_per_week: acceleratedClassesPerWeek,

// // // // //       start_date: acceleratedStartDate,
// // // // //     };

// // // // //     console.log(
// // // // //       "CREATE TUTOR REQUEST BODY:",
// // // // //       JSON.stringify(requestBody, null, 2)
// // // // //     );

// // // // //     // =====================================
// // // // //     // STEP 6: AUTHENTICATION
// // // // //     // =====================================

// // // // //     const token = await AsyncStorage.getItem("token");

// // // // //     if (!token) {
// // // // //       Alert.alert(
// // // // //         "Authentication Error",
// // // // //         "Your login session has expired. Please login again."
// // // // //       );
// // // // //       return;
// // // // //     }

// // // // //     // =====================================
// // // // //     // STEP 7: SEND REQUEST
// // // // //     // =====================================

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
// // // // //       data = responseText ? JSON.parse(responseText) : {};
// // // // //     } catch (error) {
// // // // //       data = {
// // // // //         message: responseText || "Invalid server response.",
// // // // //       };
// // // // //     }

// // // // //     console.log("CREATE REQUEST STATUS:", response.status);
// // // // //     console.log("CREATE REQUEST RESPONSE:", data);

// // // // //     // =====================================
// // // // //     // STEP 8: SUCCESS RESPONSE
// // // // //     // =====================================

// // // // //     if (response.ok && data?.success !== false) {
// // // // //       const totalTutors = data?.total_tutors ?? tutorIds.length;

// // // // //       setRequestModal(false);

// // // // //       setSelectedTutors([]);
// // // // //       setSelectedRequestDay("");
// // // // //       setSelectedRequestTime("");

// // // // //       resetLearningFields();

// // // // //       let successMessage =
// // // // //         data?.message || "Tutor request created successfully.";

// // // // //       successMessage += `\n\nRequest Group ID: ${
// // // // //         data?.request_group_id ?? "N/A"
// // // // //       }`;

// // // // //       successMessage += `\nRequest ID: ${
// // // // //         data?.request_id ?? "N/A"
// // // // //       }`;

// // // // //       successMessage += `\n\nTotal Tutors: ${totalTutors}`;

// // // // //       successMessage += `\n\nCourse Plan: ${
// // // // //         data?.plan_type || planType
// // // // //       }`;

// // // // //       successMessage += `\nOriginal Duration: ${
// // // // //         data?.original_duration_weeks ?? "N/A"
// // // // //       } weeks`;

// // // // //       successMessage += `\nOriginal Classes Per Week: ${
// // // // //         data?.original_classes_per_week ?? "N/A"
// // // // //       }`;

// // // // //       successMessage += `\nRequested Duration: ${
// // // // //         data?.requested_duration_weeks ?? "N/A"
// // // // //       } weeks`;

// // // // //       successMessage += `\nRequested Classes Per Week: ${
// // // // //         data?.requested_classes_per_week ?? "N/A"
// // // // //       }`;

// // // // //       successMessage += `\nTotal Classes: ${
// // // // //         data?.total_classes ?? "N/A"
// // // // //       }`;

// // // // //       successMessage += `\n\nStart Date: ${
// // // // //         data?.start_date ?? "N/A"
// // // // //       }`;

// // // // //       if (data?.current_tutor_id) {
// // // // //         successMessage += `\n\nFirst Tutor ID: ${data.current_tutor_id}`;
// // // // //       }

// // // // //       if (data?.response_deadline) {
// // // // //         successMessage += "\nFirst tutor has 2 minutes to accept.";
// // // // //       }

// // // // //       Alert.alert(
// // // // //         "Request Sent Successfully",
// // // // //         successMessage,
// // // // //         [
// // // // //           {
// // // // //             text: "OK",
// // // // //             onPress: () => {
// // // // //               fetchTutors(sortBy);
// // // // //             },
// // // // //           },
// // // // //         ]
// // // // //       );

// // // // //       return;
// // // // //     }

// // // // //     // =====================================
// // // // //     // STEP 9: BACKEND VALIDATION ERRORS
// // // // //     // =====================================

// // // // //     const serverMessage =
// // // // //       data?.message ||
// // // // //       data?.error ||
// // // // //       data?.title ||
// // // // //       data?.detail ||
// // // // //       `Server returned HTTP ${response.status}.`;

// // // // //     let additionalMessage = "";

// // // // //     if (data?.request_group_id) {
// // // // //       additionalMessage +=
// // // // //         `\n\nRequest Group ID: ${data.request_group_id}`;
// // // // //     }

// // // // //     if (data?.original_total_classes != null) {
// // // // //       additionalMessage +=
// // // // //         `\n\nOriginal Total Classes: ${data.original_total_classes}`;
// // // // //     }

// // // // //     if (data?.requested_total_classes != null) {
// // // // //       additionalMessage +=
// // // // //         `\nRequested Total Classes: ${data.requested_total_classes}`;
// // // // //     }

// // // // //     if (
// // // // //       Array.isArray(data?.missing_tutor_ids) &&
// // // // //       data.missing_tutor_ids.length > 0
// // // // //     ) {
// // // // //       additionalMessage +=
// // // // //         `\n\nMissing Tutor IDs: ${data.missing_tutor_ids.join(", ")}`;
// // // // //     }

// // // // //     if (data?.error) {
// // // // //       additionalMessage += `\n\nDetails: ${data.error}`;
// // // // //     }

// // // // //     Alert.alert(
// // // // //       `Request Failed (${response.status})`,
// // // // //       `${serverMessage}${additionalMessage}`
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


// // // // //   // ======================================================
// // // // //   // FLATTEN BACKEND RESPONSE
// // // // //   //
// // // // //   // Backend: one object per tutor with common_slots[].
// // // // //   // Backend already keeps only tutors having at least one
// // // // //   // available slot, but it can also return non-available
// // // // //   // slots (reschedule/preschedule), so only is_available
// // // // //   // slots are shown. Backend sort order is preserved.
// // // // //   // ======================================================

// // // // //   const flattenedTutors = tutorsData.flatMap((tutor) => {
// // // // //     const slots = Array.isArray(tutor?.common_slots) ? tutor.common_slots : [];

// // // // //     return slots
// // // // //       .filter(
// // // // //         (slot) =>
// // // // //           slot?.is_available === true &&
// // // // //           String(slot?.day || "").trim() !== "" &&
// // // // //           String(slot?.time || "").trim() !== ""
// // // // //       )
// // // // //       .map((slot, index) => {
// // // // //         const day = String(slot.day).trim();
// // // // //         const time = String(slot.time).trim();

// // // // //         return {
// // // // //           id: `${tutor.tutor_id}-${day}-${time}-${
// // // // //             slot.lt_room_id ?? "room"
// // // // //           }-${index}`,

// // // // //           // TUTOR
// // // // //           tutor_id: tutor?.tutor_id,
// // // // //           tutor_name: tutor?.tutor_name || "Tutor",
// // // // //           location: tutor?.location || "",
// // // // //           qualification: tutor?.qualification || "",
// // // // //           experience: tutor?.experience ?? "",
// // // // //           teaching_mode: tutor?.teaching_mode || "Non-Visiting",

// // // // //           // COURSE
// // // // //           course_id: tutor?.course_id ?? Number(courseId),
// // // // //           institute: tutor?.institute || "",
// // // // //           grade: tutor?.grade || "",
// // // // //           lab_completed: tutor?.lab_completed ?? null,
// // // // //           previous_teachers: Array.isArray(tutor?.previous_teachers)
// // // // //             ? tutor.previous_teachers
// // // // //             : [],
// // // // //           programming_languages: Array.isArray(tutor?.programming_languages)
// // // // //             ? tutor.programming_languages
// // // // //             : [],

// // // // //           // PAYMENT / FEEDBACK
// // // // //           hourly_rate: tutor?.hourly_rate ?? 0,
// // // // //           average_rating: tutor?.average_rating ?? 0,
// // // // //           total_reviews: tutor?.total_reviews ?? 0,

// // // // //           // SLOT
// // // // //           day,
// // // // //           time,
// // // // //           is_available: true,
// // // // //           availability_message: slot?.availability_message || "Available",

// // // // //           // LT ROOM
// // // // //           lt_room_id: slot?.lt_room_id ?? null,
// // // // //           lt_room_name: slot?.lt_room_name || "LT Room",
// // // // //           lt_room_capacity: slot?.lt_room_capacity ?? 0,
// // // // //           lt_booked_count: slot?.lt_booked_count ?? 0,
// // // // //           lt_remaining_capacity: slot?.lt_remaining_capacity ?? 0,
// // // // //         };
// // // // //       });
// // // // //   });

// // // // //   // ======================================================
// // // // //   // SEARCH FILTER
// // // // //   // Supports tutor name, previous teacher name,
// // // // //   // institute, qualification, programming language,
// // // // //   // previous teacher institute and study year.
// // // // //   // ======================================================

// // // // //   const searchText = String(search || "").trim().toLowerCase();

// // // // //   const filteredTutors = flattenedTutors.filter((item) => {
// // // // //     if (!searchText) return true;

// // // // //     const tutorName = String(item?.tutor_name || "").toLowerCase();
// // // // //     const institute = String(item?.institute || "").toLowerCase();
// // // // //     const qualification = String(item?.qualification || "").toLowerCase();

// // // // //     const languages = (
// // // // //       Array.isArray(item?.programming_languages)
// // // // //         ? item.programming_languages
// // // // //         : []
// // // // //     )
// // // // //       .map((language) => String(language?.language_name || "").toLowerCase())
// // // // //       .join(" ");

// // // // //     const previousTeachers = Array.isArray(item?.previous_teachers)
// // // // //       ? item.previous_teachers
// // // // //       : [];

// // // // //     const previousTeacherMatches = previousTeachers.some((teacher) => {
// // // // //       const teacherName = String(teacher?.teacher_name || "").toLowerCase();
// // // // //       const teacherInstitute = String(teacher?.institute || "").toLowerCase();
// // // // //       const studyYear = String(teacher?.study_year || "").toLowerCase();
// // // // //       const description = String(teacher?.description || "").toLowerCase();

// // // // //       return (
// // // // //         teacherName.includes(searchText) ||
// // // // //         teacherInstitute.includes(searchText) ||
// // // // //         studyYear.includes(searchText) ||
// // // // //         description.includes(searchText)
// // // // //       );
// // // // //     });

// // // // //     return (
// // // // //       tutorName.includes(searchText) ||
// // // // //       institute.includes(searchText) ||
// // // // //       qualification.includes(searchText) ||
// // // // //       languages.includes(searchText) ||
// // // // //       previousTeacherMatches
// // // // //     );
// // // // //   });

// // // // //   // ======================================================
// // // // //   // SORT BUTTON
// // // // //   // ======================================================

// // // // //   const renderSortButton = (option) => {
// // // // //     const active = sortBy === option.key;

// // // // //     return (
// // // // //       <TouchableOpacity
// // // // //         key={option.key}
// // // // //         activeOpacity={0.8}
// // // // //         style={[styles.sortButton, active && styles.sortButtonActive]}
// // // // //         onPress={() => {
// // // // //           if (sortBy === option.key) return;
// // // // //           setSortBy(option.key);
// // // // //         }}
// // // // //       >
// // // // //         <Text
// // // // //           style={[styles.sortButtonText, active && styles.sortButtonTextActive]}
// // // // //         >
// // // // //           {option.label}
// // // // //         </Text>
// // // // //       </TouchableOpacity>
// // // // //     );
// // // // //   };

// // // // //   // ======================================================
// // // // //   // RENDER TUTOR
// // // // //   // ======================================================

// // // // //   const renderTutor = ({ item }) => {
// // // // //     const selected = isSlotSelected(item);

// // // // //     const rating = getRating(item);
// // // // //     const reviews = getReviewCount(item);
// // // // //     const institute = getInstitute(item);
// // // // //     const grade = getGrade(item);
// // // // //     const hourlyRate = getHourlyRate(item);
// // // // //     const roomCapacity = getRoomCapacity(item);
// // // // //     const bookedCount = getBookedCount(item);
// // // // //     const remainingCapacity = getRemainingCapacity(item);

// // // // //     const labCompleted = parseBoolean(item?.lab_completed);
// // // // //     const languages = Array.isArray(item?.programming_languages)
// // // // //       ? item.programming_languages
// // // // //       : [];
// // // // //     const previousTeachers = Array.isArray(item?.previous_teachers)
// // // // //       ? item.previous_teachers
// // // // //       : [];

// // // // //     return (
// // // // //       <View style={[styles.card, selected && styles.cardSelected]}>
// // // // //         {/* HEADER */}
// // // // //         <View style={styles.cardHeader}>
// // // // //           <View style={styles.avatarContainer}>
// // // // //             <Text style={styles.avatarText}>
// // // // //               {item?.tutor_name ? item.tutor_name.charAt(0).toUpperCase() : "T"}
// // // // //             </Text>
// // // // //           </View>

// // // // //           <View style={styles.headerInfo}>
// // // // //             <Text style={styles.tutorName} numberOfLines={1}>
// // // // //               {item?.tutor_name || "Tutor"}
// // // // //             </Text>

// // // // //             <View style={styles.ratingRow}>
// // // // //               <Icon name="star" size={16} color="#F59E0B" />
// // // // //               <Text style={styles.ratingVal}>{rating.toFixed(1)}</Text>
// // // // //               <Text style={styles.reviewCount}>({reviews} reviews)</Text>
// // // // //             </View>
// // // // //           </View>

// // // // //           <View style={[styles.checkbox, selected && styles.checkboxSelected]}>
// // // // //             {selected && <Icon name="check" size={18} color="#FFFFFF" />}
// // // // //           </View>
// // // // //         </View>

// // // // //         {/* INSTITUTE / GRADE */}
// // // // //         <View style={styles.tutorInfoRow}>
// // // // //           <View style={styles.infoItem}>
// // // // //             <Icon name="school" size={15} color="#64748B" />
// // // // //             <Text style={styles.infoText} numberOfLines={1}>
// // // // //               {institute}
// // // // //             </Text>
// // // // //           </View>

// // // // //           <View style={styles.infoItem}>
// // // // //             <Icon name="grade" size={15} color="#64748B" />
// // // // //             <Text style={styles.infoText}>Grade: {grade}</Text>
// // // // //           </View>
// // // // //         </View>

// // // // //         {/* QUALIFICATION / EXPERIENCE */}
// // // // //         <View style={styles.tutorInfoRow}>
// // // // //           <View style={styles.infoItem}>
// // // // //             <Icon name="workspace-premium" size={15} color="#64748B" />
// // // // //             <Text style={styles.infoText} numberOfLines={1}>
// // // // //               {item?.qualification || "Qualification unavailable"}
// // // // //             </Text>
// // // // //           </View>

// // // // //           <View style={styles.infoItem}>
// // // // //             <Icon name="work" size={15} color="#64748B" />
// // // // //             <Text style={styles.infoText} numberOfLines={1}>
// // // // //               {item?.experience !== "" && item?.experience != null
// // // // //                 ? `${item.experience} years`
// // // // //                 : "Experience N/A"}
// // // // //             </Text>
// // // // //           </View>
// // // // //         </View>

// // // // //         {/* LAB COMPLETED */}
// // // // //         {labCompleted !== null && (
// // // // //           <View style={styles.labRow}>
// // // // //             <Icon
// // // // //               name={labCompleted ? "check-circle" : "cancel"}
// // // // //               size={16}
// // // // //               color={labCompleted ? "#16A34A" : "#94A3B8"}
// // // // //             />
// // // // //             <Text
// // // // //               style={[
// // // // //                 styles.labText,
// // // // //                 { color: labCompleted ? "#15803D" : "#64748B" },
// // // // //               ]}
// // // // //             >
// // // // //               {labCompleted ? "Lab completed" : "Lab not completed"}
// // // // //             </Text>
// // // // //           </View>
// // // // //         )}

// // // // //         {/* PROGRAMMING LANGUAGES */}
// // // // //         {languages.length > 0 && (
// // // // //           <View style={styles.chipsSection}>
// // // // //             <Text style={styles.chipsLabel}>Programming Languages</Text>
// // // // //             <View style={styles.chipsWrap}>
// // // // //               {languages.map((lang, index) => (
// // // // //                 <View
// // // // //                   key={`${lang?.language_id ?? index}-${index}`}
// // // // //                   style={styles.languageChip}
// // // // //                 >
// // // // //                   <Text style={styles.languageChipText}>
// // // // //                     {lang?.language_name || "Language"}
// // // // //                   </Text>
// // // // //                 </View>
// // // // //               ))}
// // // // //             </View>
// // // // //           </View>
// // // // //         )}

// // // // //         {/* PREVIOUS TEACHERS */}
// // // // //         {previousTeachers.length > 0 && (
// // // // //           <View style={styles.chipsSection}>
// // // // //             <Text style={styles.chipsLabel}>Previous Teachers</Text>
// // // // //             {previousTeachers.slice(0, 3).map((teacher, index) => (
// // // // //               <View
// // // // //                 key={`${teacher?.previous_teacher_id ?? index}-${index}`}
// // // // //                 style={styles.previousTeacherRow}
// // // // //               >
// // // // //                 <Icon name="person-outline" size={14} color="#64748B" />
// // // // //                 <Text style={styles.previousTeacherText} numberOfLines={1}>
// // // // //                   {teacher?.teacher_name || "Teacher"}
// // // // //                   {teacher?.institute ? ` • ${teacher.institute}` : ""}
// // // // //                   {teacher?.study_year ? ` • ${teacher.study_year}` : ""}
// // // // //                 </Text>
// // // // //               </View>
// // // // //             ))}
// // // // //             {previousTeachers.length > 3 && (
// // // // //               <Text style={styles.moreText}>
// // // // //                 +{previousTeachers.length - 3} more
// // // // //               </Text>
// // // // //             )}
// // // // //           </View>
// // // // //         )}

// // // // //         {/* PAYMENT */}
// // // // //         <View style={styles.feeRow}>
// // // // //           <Icon name="payments" size={17} color={PRIMARY_COLOR} />
// // // // //           <Text style={styles.feeText}>Rs. {hourlyRate} / hour</Text>
// // // // //         </View>

// // // // //         {/* LOCATION */}
// // // // //         <View style={styles.locationContainer}>
// // // // //           <View style={styles.metaRow}>
// // // // //             <Icon name="place" size={17} color="#64748B" />
// // // // //             <Text style={styles.metaText} numberOfLines={2}>
// // // // //               {item?.location || "Tutor location unavailable"}
// // // // //             </Text>
// // // // //           </View>

// // // // //           <View style={styles.modeBadge}>
// // // // //             <Icon name="home" size={14} color={PRIMARY_COLOR} />
// // // // //             <Text style={styles.modeBadgeText}>Non-Visiting</Text>
// // // // //           </View>
// // // // //         </View>

// // // // //         {/* LT ROOM */}
// // // // //         <View style={styles.ltRoomCard}>
// // // // //           <View style={styles.ltRoomHeader}>
// // // // //             <View style={styles.ltRoomTitleRow}>
// // // // //               <Icon name="meeting-room" size={18} color={PRIMARY_COLOR} />
// // // // //               <Text style={styles.ltRoomTitle}>
// // // // //                 {item?.lt_room_name || "LT Room"}
// // // // //               </Text>
// // // // //             </View>

// // // // //             <View style={styles.ltAvailableBadge}>
// // // // //               <View style={styles.ltAvailableDot} />
// // // // //               <Text style={styles.ltAvailableText}>Available</Text>
// // // // //             </View>
// // // // //           </View>

// // // // //           <View style={styles.ltRoomStats}>
// // // // //             <View style={styles.ltRoomStat}>
// // // // //               <Icon name="groups" size={16} color="#64748B" />
// // // // //               <Text style={styles.ltRoomStatText}>
// // // // //                 Capacity: {roomCapacity}
// // // // //               </Text>
// // // // //             </View>

// // // // //             <View style={styles.ltRoomStat}>
// // // // //               <Icon name="person" size={16} color="#64748B" />
// // // // //               <Text style={styles.ltRoomStatText}>Booked: {bookedCount}</Text>
// // // // //             </View>

// // // // //             <View style={styles.ltRoomStat}>
// // // // //               <Icon name="event-seat" size={16} color={PRIMARY_COLOR} />
// // // // //               <Text style={styles.ltRoomRemainingText}>
// // // // //                 Remaining: {remainingCapacity}
// // // // //               </Text>
// // // // //             </View>
// // // // //           </View>
// // // // //         </View>

// // // // //         {/* SLOT */}
// // // // //         <View style={styles.slotCardAvailable}>
// // // // //           <View style={styles.slotHeaderRow}>
// // // // //             <View style={styles.statusBadge}>
// // // // //               <View style={styles.statusDot} />
// // // // //               <Text style={styles.statusText}>Available Slot</Text>
// // // // //             </View>
// // // // //           </View>

// // // // //           <View style={styles.slotDetailGrid}>
// // // // //             <View style={styles.slotDetailItem}>
// // // // //               <Icon name="event" size={16} color="#475569" />
// // // // //               <Text style={styles.slotDetailText}>{item?.day}</Text>
// // // // //             </View>

// // // // //             <View style={styles.slotDetailItem}>
// // // // //               <Icon name="schedule" size={16} color="#475569" />
// // // // //               <Text style={styles.slotDetailText}>{item?.time}</Text>
// // // // //             </View>
// // // // //           </View>

// // // // //           <Text style={styles.availabilityMessage}>
// // // // //             {item?.availability_message || "LT room is available for this slot."}
// // // // //           </Text>
// // // // //         </View>

// // // // //         {/* SELECT BUTTON */}
// // // // //         <TouchableOpacity
// // // // //           style={[
// // // // //             styles.requestButton,
// // // // //             selected && styles.requestButtonSelected,
// // // // //           ]}
// // // // //           activeOpacity={0.8}
// // // // //           onPress={() => toggleTutorSelection(item)}
// // // // //         >
// // // // //           <Icon
// // // // //             name={selected ? "check-circle" : "add-circle-outline"}
// // // // //             size={18}
// // // // //             color="#FFFFFF"
// // // // //           />
// // // // //           <Text style={styles.requestButtonText}>
// // // // //             {selected ? "Tutor Selected" : "Select Tutor"}
// // // // //           </Text>
// // // // //         </TouchableOpacity>
// // // // //       </View>
// // // // //     );
// // // // //   };

// // // // //   // ======================================================
// // // // //   // MAIN UI
// // // // //   // ======================================================

// // // // //   return (
// // // // //     <SafeAreaView style={styles.container}>
// // // // //       <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />

// // // // //       {/* TOP BAR */}
// // // // //       <View style={styles.topBar}>
// // // // //         <TouchableOpacity
// // // // //           style={styles.backButton}
// // // // //           onPress={() => navigation.goBack()}
// // // // //           hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
// // // // //         >
// // // // //           <Icon name="arrow-back" size={22} color="#0F172A" />
// // // // //         </TouchableOpacity>

// // // // //         <View style={styles.titleContainer}>
// // // // //           <Text style={styles.headerSubtitle}>NON-VISITING TUTOR</Text>
// // // // //           <Text style={styles.headerTitle} numberOfLines={1}>
// // // // //             {courseName || "Available Tutors"}
// // // // //           </Text>
// // // // //         </View>

// // // // //         <View style={{ width: 40 }} />
// // // // //       </View>

// // // // //       {/* MODE INFORMATION */}
// // // // //       <View style={styles.modeInformation}>
// // // // //         <View style={styles.modeInformationIcon}>
// // // // //           <Icon name="home" size={18} color={PRIMARY_COLOR} />
// // // // //         </View>

// // // // //         <View style={styles.modeInformationTextContainer}>
// // // // //           <Text style={styles.modeInformationTitle}>Non-Visiting Learning</Text>
// // // // //           <Text style={styles.modeInformationText}>
// // // // //             You will attend your class at the tutor's location in an available
// // // // //             LT room.
// // // // //           </Text>
// // // // //         </View>
// // // // //       </View>

// // // // //       {/* SEARCH */}
// // // // //       <View style={styles.searchSection}>
// // // // //         <View style={styles.searchInputContainer}>
// // // // //           <Icon name="search" size={20} color="#94A3B8" />

// // // // //           <TextInput
// // // // //             placeholder="Search tutor, previous tutor, institute..."
// // // // //             placeholderTextColor="#94A3B8"
// // // // //             value={search}
// // // // //             onChangeText={setSearch}
// // // // //             style={styles.searchInput}
// // // // //             clearButtonMode="while-editing"
// // // // //           />

// // // // //           {search.length > 0 && Platform.OS !== "ios" && (
// // // // //             <TouchableOpacity onPress={() => setSearch("")}>
// // // // //               <Icon name="close" size={18} color="#94A3B8" />
// // // // //             </TouchableOpacity>
// // // // //           )}
// // // // //         </View>
// // // // //       </View>

// // // // //       {/* SORT */}
// // // // //       <View style={styles.sortSection}>
// // // // //         <Text style={styles.sortLabel}>Sort by:</Text>
// // // // //         <View style={styles.sortButtonsRow}>
// // // // //           {SORT_OPTIONS.map(renderSortButton)}
// // // // //         </View>
// // // // //       </View>

// // // // //       {/* SELECTED TUTOR SUMMARY */}
// // // // //       {selectedTutors.length > 0 && (
// // // // //         <View style={styles.selectionBar}>
// // // // //           <View style={styles.selectionInfo}>
// // // // //             <View style={styles.selectionCountCircle}>
// // // // //               <Text style={styles.selectionCountText}>
// // // // //                 {selectedTutors.length}
// // // // //               </Text>
// // // // //             </View>

// // // // //             <View style={styles.selectionTextContainer}>
// // // // //               <Text style={styles.selectionTitle}>
// // // // //                 Tutor{selectedTutors.length === 1 ? "" : "s"} Selected
// // // // //               </Text>

// // // // //               <Text style={styles.selectionSubtitle} numberOfLines={1}>
// // // // //                 {selectedRequestDay} • {selectedRequestTime}
// // // // //               </Text>
// // // // //             </View>
// // // // //           </View>

// // // // //           <View style={styles.selectionActions}>
// // // // //             <TouchableOpacity
// // // // //               onPress={clearSelectedTutors}
// // // // //               style={styles.clearButton}
// // // // //             >
// // // // //               <Icon name="clear" size={18} color="#64748B" />
// // // // //             </TouchableOpacity>

// // // // //             <TouchableOpacity
// // // // //               onPress={openRequestModal}
// // // // //               style={styles.continueButton}
// // // // //             >
// // // // //               <Text style={styles.continueButtonText}>Continue</Text>
// // // // //               <Icon name="arrow-forward" size={17} color="#FFFFFF" />
// // // // //             </TouchableOpacity>
// // // // //           </View>
// // // // //         </View>
// // // // //       )}

// // // // //       {/* TUTOR LIST */}
// // // // //       {loading ? (
// // // // //         <View style={styles.centerContainer}>
// // // // //           <ActivityIndicator size="large" color={PRIMARY_COLOR} />
// // // // //           <Text style={styles.loadingText}>Finding available tutors...</Text>
// // // // //         </View>
// // // // //       ) : (
// // // // //         <FlatList
// // // // //           data={filteredTutors}
// // // // //           keyExtractor={(item) => String(item.id)}
// // // // //           renderItem={renderTutor}
// // // // //           extraData={selectedTutors}
// // // // //           contentContainerStyle={[
// // // // //             styles.listContent,
// // // // //             selectedTutors.length > 0 && styles.listContentWithSelection,
// // // // //           ]}
// // // // //           showsVerticalScrollIndicator={false}
// // // // //           keyboardShouldPersistTaps="handled"
// // // // //           ListEmptyComponent={
// // // // //             <View style={styles.emptyContainer}>
// // // // //               <View style={styles.emptyIconCircle}>
// // // // //                 <Icon name="meeting-room" size={32} color="#94A3B8" />
// // // // //               </View>

// // // // //               <Text style={styles.emptyTitle}>No Tutors Available</Text>

// // // // //               <Text style={styles.emptySubtext}>
// // // // //                 {search
// // // // //                   ? "No tutor matches your search."
// // // // //                   : emptyMessage || DEFAULT_EMPTY_MESSAGE}
// // // // //               </Text>
// // // // //             </View>
// // // // //           }
// // // // //         />
// // // // //       )}

// // // // //       {/* REQUEST MODAL */}
// // // // //       <Modal
// // // // //         visible={requestModal}
// // // // //         transparent
// // // // //         animationType="fade"
// // // // //         onRequestClose={closeRequestModal}
// // // // //       >
// // // // //         <View style={styles.modalOverlay}>
// // // // //           <View style={styles.modalCard}>
// // // // //             {/* MODAL HEADER */}
// // // // //             <View style={styles.modalHeader}>
// // // // //               <View style={styles.modalHeaderTextContainer}>
// // // // //                 <Text style={styles.modalHeaderTitle}>Class Request</Text>
// // // // //                 <Text style={styles.modalHeaderSubtitle}>
// // // // //                   {selectedTutors.length} tutor
// // // // //                   {selectedTutors.length === 1 ? "" : "s"} selected
// // // // //                 </Text>
// // // // //               </View>

// // // // //               <TouchableOpacity
// // // // //                 onPress={closeRequestModal}
// // // // //                 disabled={requestLoading}
// // // // //                 style={styles.modalCloseButton}
// // // // //               >
// // // // //                 <Icon name="close" size={20} color="#64748B" />
// // // // //               </TouchableOpacity>
// // // // //             </View>

// // // // //             <ScrollView
// // // // //               showsVerticalScrollIndicator={false}
// // // // //               keyboardShouldPersistTaps="handled"
// // // // //               contentContainerStyle={styles.modalBody}
// // // // //             >
// // // // //               {/* SELECTED TUTORS */}
// // // // //               <Text style={styles.fieldLabel}>Selected Tutors</Text>

// // // // //               <View style={styles.selectedTutorsContainer}>
// // // // //                 {selectedTutors.map((tutor, index) => (
// // // // //                   <View
// // // // //                     key={`${tutor.tutor_id}-${index}`}
// // // // //                     style={styles.selectedTutorRow}
// // // // //                   >
// // // // //                     <View style={styles.selectedTutorAvatar}>
// // // // //                       <Text style={styles.selectedTutorAvatarText}>
// // // // //                         {tutor?.tutor_name
// // // // //                           ? tutor.tutor_name.charAt(0).toUpperCase()
// // // // //                           : "T"}
// // // // //                       </Text>
// // // // //                     </View>

// // // // //                     <View style={styles.selectedTutorInfo}>
// // // // //                       <Text style={styles.selectedTutorName} numberOfLines={1}>
// // // // //                         {tutor.tutor_name}
// // // // //                       </Text>

// // // // //                       <Text
// // // // //                         style={styles.selectedTutorDetails}
// // // // //                         numberOfLines={1}
// // // // //                       >
// // // // //                         {tutor.institute || "Institute unavailable"}
// // // // //                       </Text>

// // // // //                       <Text style={styles.selectedTutorRoom} numberOfLines={1}>
// // // // //                         {tutor.lt_room_name || "LT Room"} • Remaining:{" "}
// // // // //                         {tutor.lt_remaining_capacity}
// // // // //                       </Text>
// // // // //                     </View>

// // // // //                     <TouchableOpacity
// // // // //                       disabled={requestLoading}
// // // // //                       onPress={() => toggleTutorSelection(tutor)}
// // // // //                       style={styles.removeTutorButton}
// // // // //                     >
// // // // //                       <Icon name="close" size={18} color="#64748B" />
// // // // //                     </TouchableOpacity>
// // // // //                   </View>
// // // // //                 ))}
// // // // //               </View>

// // // // //               {/* SELECTED SLOT */}
// // // // //               <View style={styles.summaryCard}>
// // // // //                 <Text style={styles.summaryTitle}>Selected Slot</Text>

// // // // //                 <View style={styles.summaryRow}>
// // // // //                   <Icon name="event" size={16} color={PRIMARY_COLOR} />
// // // // //                   <Text style={styles.summaryText}>{selectedRequestDay}</Text>
// // // // //                 </View>

// // // // //                 <View style={styles.summaryRow}>
// // // // //                   <Icon name="schedule" size={16} color={PRIMARY_COLOR} />
// // // // //                   <Text style={styles.summaryText}>{selectedRequestTime}</Text>
// // // // //                 </View>

// // // // //                 <View style={styles.summaryModeRow}>
// // // // //                   <Icon name="home" size={16} color={PRIMARY_COLOR} />
// // // // //                   <Text style={styles.summaryModeText}>
// // // // //                     Student will visit the tutor's location
// // // // //                   </Text>
// // // // //                 </View>

// // // // //                 <View style={styles.summaryModeRow}>
// // // // //                   <Icon name="meeting-room" size={16} color={PRIMARY_COLOR} />
// // // // //                   <Text style={styles.summaryModeText}>
// // // // //                     LT room availability confirmed
// // // // //                   </Text>
// // // // //                 </View>
// // // // //               </View>

// // // // //               {/* INFO */}
// // // // //               <View style={styles.infoNotice}>
// // // // //                 <Icon name="info-outline" size={18} color={PRIMARY_COLOR} />
// // // // //                 <Text style={styles.infoNoticeText}>
// // // // //                   The first selected tutor will receive your request first. If
// // // // //                   the tutor does not accept within 2 minutes, the request can
// // // // //                   move to the next selected tutor.
// // // // //                 </Text>
// // // // //               </View>

// // // // //               {/* ===================================== */}
// // // // //               {/* LEARNING MODE */}
// // // // //               {/* ===================================== */}

// // // // //               {/* <Text style={styles.fieldLabel}>Learning Mode</Text>

// // // // //               <View style={styles.segmentedControl}>
// // // // //                 <TouchableOpacity
// // // // //                   style={[
// // // // //                     styles.segmentButton,
// // // // //                     learningMode === "FullTime" && styles.segmentButtonActive,
// // // // //                   ]}
// // // // //                   onPress={() => setLearningMode("FullTime")}
// // // // //                   disabled={requestLoading}
// // // // //                 >
// // // // //                   <Text
// // // // //                     style={[
// // // // //                       styles.segmentText,
// // // // //                       learningMode === "FullTime" && styles.segmentTextActive,
// // // // //                     ]}
// // // // //                   >
// // // // //                     Full Time
// // // // //                   </Text>
// // // // //                 </TouchableOpacity>

// // // // //                 <TouchableOpacity
// // // // //                   style={[
// // // // //                     styles.segmentButton,
// // // // //                     learningMode === "SpecificTime" &&
// // // // //                       styles.segmentButtonActive,
// // // // //                   ]}
// // // // //                   onPress={() => setLearningMode("SpecificTime")}
// // // // //                   disabled={requestLoading}
// // // // //                 >
// // // // //                   <Text
// // // // //                     style={[
// // // // //                       styles.segmentText,
// // // // //                       learningMode === "SpecificTime" &&
// // // // //                         styles.segmentTextActive,
// // // // //                     ]}
// // // // //                   >
// // // // //                     Specific Time
// // // // //                   </Text>
// // // // //                 </TouchableOpacity>
// // // // //               </View> */}

// // // // //               {/* DURATION */}
// // // // //               {/* {learningMode === "SpecificTime" && (
// // // // //                 <View style={styles.durationSection}>
// // // // //                   <Text style={styles.fieldLabel}>Duration Value</Text>

// // // // //                   <View style={styles.textInputWrapper}>
// // // // //                     <Icon
// // // // //                       name="timer"
// // // // //                       size={18}
// // // // //                       color="#94A3B8"
// // // // //                       style={{ marginRight: 8 }}
// // // // //                     />

// // // // //                     <TextInput
// // // // //                       placeholder="e.g. 4"
// // // // //                       placeholderTextColor="#94A3B8"
// // // // //                       keyboardType="numeric"
// // // // //                       value={learningDuration}
// // // // //                       onChangeText={setLearningDuration}
// // // // //                       style={styles.modalTextInput}
// // // // //                       editable={!requestLoading}
// // // // //                     />
// // // // //                   </View>

// // // // //                   <Text style={[styles.fieldLabel, { marginTop: 14 }]}>
// // // // //                     Duration Unit
// // // // //                   </Text>

// // // // //                   <View style={styles.unitChipContainer}>
// // // // //                     {DURATION_UNITS.map((unit) => {
// // // // //                       const isSelected = learningDurationUnit === unit;

// // // // //                       return (
// // // // //                         <TouchableOpacity
// // // // //                           key={unit}
// // // // //                           style={[
// // // // //                             styles.unitChip,
// // // // //                             isSelected && styles.unitChipSelected,
// // // // //                           ]}
// // // // //                           onPress={() => setLearningDurationUnit(unit)}
// // // // //                           disabled={requestLoading}
// // // // //                         >
// // // // //                           <Text
// // // // //                             style={[
// // // // //                               styles.unitChipText,
// // // // //                               isSelected && styles.unitChipTextSelected,
// // // // //                             ]}
// // // // //                           >
// // // // //                             {unit}
// // // // //                           </Text>
// // // // //                         </TouchableOpacity>
// // // // //                       );
// // // // //                     })}
// // // // //                   </View>
// // // // //                 </View>
// // // // //               )} */}

// // // // //               {/* ===================================== */}
// // // // //               {/* COURSE COMPLETION PLAN */}
// // // // //               {/* ===================================== */}

// // // // //               <Text style={[styles.fieldLabel, { marginTop: 4 }]}>
// // // // //                 Course Completion Plan
// // // // //               </Text>

// // // // //               <Text
// // // // //                 style={{ color: "#64748B", fontSize: 12, marginBottom: 10 }}
// // // // //               >
// // // // //                 Choose whether you want to follow the normal course duration or
// // // // //                 complete the course in a shorter period.
// // // // //               </Text>

// // // // //               <View style={styles.segmentedControl}>
// // // // //                 <TouchableOpacity
// // // // //                   style={[
// // // // //                     styles.segmentButton,
// // // // //                     planType === "Normal" && styles.segmentButtonActive,
// // // // //                   ]}
// // // // //                   onPress={() => setPlanType("Normal")}
// // // // //                   disabled={requestLoading}
// // // // //                 >
// // // // //                   <Text
// // // // //                     style={[
// // // // //                       styles.segmentText,
// // // // //                       planType === "Normal" && styles.segmentTextActive,
// // // // //                     ]}
// // // // //                   >
// // // // //                     Normal
// // // // //                   </Text>
// // // // //                 </TouchableOpacity>

// // // // //                 <TouchableOpacity
// // // // //                   style={[
// // // // //                     styles.segmentButton,
// // // // //                     planType === "Accelerated" && styles.segmentButtonActive,
// // // // //                   ]}
// // // // //                   onPress={() => setPlanType("Accelerated")}
// // // // //                   disabled={requestLoading}
// // // // //                 >
// // // // //                   <Text
// // // // //                     style={[
// // // // //                       styles.segmentText,
// // // // //                       planType === "Accelerated" && styles.segmentTextActive,
// // // // //                     ]}
// // // // //                   >
// // // // //                     Accelerated
// // // // //                   </Text>
// // // // //                 </TouchableOpacity>
// // // // //               </View>

// // // // //               {planType === "Accelerated" && (
// // // // //                 <View style={styles.durationSection}>
// // // // //                   <View
// // // // //                     style={{
// // // // //                       backgroundColor: "#E8F5F2",
// // // // //                       padding: 12,
// // // // //                       borderRadius: 10,
// // // // //                       marginBottom: 15,
// // // // //                     }}
// // // // //                   >
// // // // //                     <Text
// // // // //                       style={{
// // // // //                         color: "#1E8E7E",
// // // // //                         fontWeight: "700",
// // // // //                         fontSize: 14,
// // // // //                       }}
// // // // //                     >
// // // // //                       Accelerated Course Plan
// // // // //                     </Text>

// // // // //                     <Text
// // // // //                       style={{ color: "#475569", fontSize: 12, marginTop: 5 }}
// // // // //                     >
// // // // //                       Request more classes per week to complete your course
// // // // //                       sooner. The tutor must accept your plan.
// // // // //                     </Text>
// // // // //                   </View>

// // // // //                   <Text style={styles.fieldLabel}>
// // // // //                     Requested Course Duration (Weeks)
// // // // //                   </Text>

// // // // //                   <View style={styles.textInputWrapper}>
// // // // //                     <Icon
// // // // //                       name="date-range"
// // // // //                       size={18}
// // // // //                       color="#94A3B8"
// // // // //                       style={{ marginRight: 8 }}
// // // // //                     />

// // // // //                     <TextInput
// // // // //                       placeholder="Example: 8"
// // // // //                       placeholderTextColor="#94A3B8"
// // // // //                       keyboardType="numeric"
// // // // //                       value={requestedDurationWeeks}
// // // // //                       onChangeText={setRequestedDurationWeeks}
// // // // //                       style={styles.modalTextInput}
// // // // //                       editable={!requestLoading}
// // // // //                     />
// // // // //                   </View>

// // // // //                   <Text style={[styles.fieldLabel, { marginTop: 14 }]}>
// // // // //                     Classes Per Week
// // // // //                   </Text>

// // // // //                   <View style={styles.textInputWrapper}>
// // // // //                     <Icon
// // // // //                       name="school"
// // // // //                       size={18}
// // // // //                       color="#94A3B8"
// // // // //                       style={{ marginRight: 8 }}
// // // // //                     />

// // // // //                     <TextInput
// // // // //                       placeholder="Example: 2"
// // // // //                       placeholderTextColor="#94A3B8"
// // // // //                       keyboardType="numeric"
// // // // //                       value={requestedClassesPerWeek}
// // // // //                       onChangeText={setRequestedClassesPerWeek}
// // // // //                       style={styles.modalTextInput}
// // // // //                       editable={!requestLoading}
// // // // //                     />
// // // // //                   </View>

// // // // //                   <Text style={[styles.fieldLabel, { marginTop: 14 }]}>
// // // // //                     Preferred Start Date
// // // // //                   </Text>

// // // // //                   <View style={styles.textInputWrapper}>
// // // // //                     <Icon
// // // // //                       name="event"
// // // // //                       size={18}
// // // // //                       color="#94A3B8"
// // // // //                       style={{ marginRight: 8 }}
// // // // //                     />

// // // // //                     <TextInput
// // // // //                       placeholder="YYYY-MM-DD"
// // // // //                       placeholderTextColor="#94A3B8"
// // // // //                       value={planStartDate}
// // // // //                       onChangeText={setPlanStartDate}
// // // // //                       style={styles.modalTextInput}
// // // // //                       editable={!requestLoading}
// // // // //                       autoCapitalize="none"
// // // // //                     />
// // // // //                   </View>

// // // // //                   <Text
// // // // //                     style={{ color: "#94A3B8", fontSize: 11, marginTop: 5 }}
// // // // //                   >
// // // // //                     Enter the date in YYYY-MM-DD format, for example
// // // // //                     2026-11-15.
// // // // //                   </Text>
// // // // //                 </View>
// // // // //               )}

// // // // //               {/* MODAL ACTIONS */}
// // // // //               <View style={styles.modalActions}>
// // // // //                 <TouchableOpacity
// // // // //                   disabled={requestLoading}
// // // // //                   style={[
// // // // //                     styles.submitButton,
// // // // //                     requestLoading && styles.disabledButton,
// // // // //                   ]}
// // // // //                   onPress={sendRequest}
// // // // //                 >
// // // // //                   {requestLoading ? (
// // // // //                     <ActivityIndicator size="small" color="#FFFFFF" />
// // // // //                   ) : (
// // // // //                     <>
// // // // //                       <Icon
// // // // //                         name="send"
// // // // //                         size={17}
// // // // //                         color="#FFFFFF"
// // // // //                         style={{ marginRight: 7 }}
// // // // //                       />
// // // // //                       <Text style={styles.submitButtonText}>
// // // // //                         Send Request to {selectedTutors.length} Tutor
// // // // //                         {selectedTutors.length === 1 ? "" : "s"}
// // // // //                       </Text>
// // // // //                     </>
// // // // //                   )}
// // // // //                 </TouchableOpacity>

// // // // //                 <TouchableOpacity
// // // // //                   disabled={requestLoading}
// // // // //                   style={styles.cancelButton}
// // // // //                   onPress={closeRequestModal}
// // // // //                 >
// // // // //                   <Text style={styles.cancelButtonText}>Cancel</Text>
// // // // //                 </TouchableOpacity>
// // // // //               </View>
// // // // //             </ScrollView>
// // // // //           </View>
// // // // //         </View>
// // // // //       </Modal>
// // // // //     </SafeAreaView>
// // // // //   );
// // // // // };

// // // // // // ======================================================
// // // // // // STYLES
// // // // // // ======================================================

// // // // // const styles = StyleSheet.create({
// // // // //   container: {
// // // // //     flex: 1,
// // // // //     backgroundColor: "#F8FAFC",
// // // // //   },

// // // // //   // TOP BAR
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

// // // // //   titleContainer: {
// // // // //     alignItems: "center",
// // // // //     flex: 1,
// // // // //   },

// // // // //   headerSubtitle: {
// // // // //     fontSize: 10,
// // // // //     fontWeight: "700",
// // // // //     color: PRIMARY_COLOR,
// // // // //     textTransform: "uppercase",
// // // // //     letterSpacing: 0.6,
// // // // //   },

// // // // //   headerTitle: {
// // // // //     fontSize: 16,
// // // // //     fontWeight: "700",
// // // // //     color: "#0F172A",
// // // // //     marginTop: 2,
// // // // //   },

// // // // //   // MODE INFORMATION
// // // // //   modeInformation: {
// // // // //     marginHorizontal: 16,
// // // // //     marginTop: 12,
// // // // //     padding: 11,
// // // // //     borderRadius: 12,
// // // // //     backgroundColor: "#F0FDFA",
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#CCFBF1",
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //   },

// // // // //   modeInformationIcon: {
// // // // //     width: 34,
// // // // //     height: 34,
// // // // //     borderRadius: 17,
// // // // //     backgroundColor: "#FFFFFF",
// // // // //     alignItems: "center",
// // // // //     justifyContent: "center",
// // // // //   },

// // // // //   modeInformationTextContainer: {
// // // // //     flex: 1,
// // // // //     marginLeft: 9,
// // // // //   },

// // // // //   modeInformationTitle: {
// // // // //     fontSize: 12,
// // // // //     fontWeight: "700",
// // // // //     color: "#115E59",
// // // // //   },

// // // // //   modeInformationText: {
// // // // //     fontSize: 11,
// // // // //     color: "#0F766E",
// // // // //     marginTop: 2,
// // // // //     lineHeight: 16,
// // // // //   },

// // // // //   // SEARCH
// // // // //   searchSection: {
// // // // //     paddingHorizontal: 16,
// // // // //     paddingTop: 12,
// // // // //     paddingBottom: 8,
// // // // //   },

// // // // //   searchInputContainer: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     backgroundColor: "#FFFFFF",
// // // // //     borderRadius: 12,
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

// // // // //   // SORT
// // // // //   sortSection: {
// // // // //     paddingHorizontal: 16,
// // // // //     paddingBottom: 12,
// // // // //     paddingTop: 4,
// // // // //     backgroundColor: "#F8FAFC",
// // // // //   },

// // // // //   sortLabel: {
// // // // //     fontSize: 13,
// // // // //     fontWeight: "700",
// // // // //     color: "#334155",
// // // // //     marginBottom: 8,
// // // // //   },

// // // // //   sortButtonsRow: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     justifyContent: "space-between",
// // // // //   },

// // // // //   sortButton: {
// // // // //     flex: 1,
// // // // //     height: 38,
// // // // //     borderRadius: 20,
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#CBD5E1",
// // // // //     backgroundColor: "#F1F5F9",
// // // // //     alignItems: "center",
// // // // //     justifyContent: "center",
// // // // //     marginHorizontal: 3,
// // // // //   },

// // // // //   sortButtonActive: {
// // // // //     backgroundColor: PRIMARY_COLOR,
// // // // //     borderColor: PRIMARY_COLOR,
// // // // //   },

// // // // //   sortButtonText: {
// // // // //     fontSize: 12,
// // // // //     fontWeight: "600",
// // // // //     color: "#475569",
// // // // //   },

// // // // //   sortButtonTextActive: {
// // // // //     color: "#FFFFFF",
// // // // //     fontWeight: "700",
// // // // //   },

// // // // //   // SELECTION BAR
// // // // //   selectionBar: {
// // // // //     marginHorizontal: 16,
// // // // //     marginBottom: 10,
// // // // //     paddingHorizontal: 10,
// // // // //     paddingVertical: 10,
// // // // //     borderRadius: 12,
// // // // //     backgroundColor: "#FFFFFF",
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#D1FAE5",
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     justifyContent: "space-between",
// // // // //   },

// // // // //   selectionInfo: {
// // // // //     flex: 1,
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //   },

// // // // //   selectionCountCircle: {
// // // // //     width: 34,
// // // // //     height: 34,
// // // // //     borderRadius: 17,
// // // // //     backgroundColor: PRIMARY_COLOR,
// // // // //     alignItems: "center",
// // // // //     justifyContent: "center",
// // // // //   },

// // // // //   selectionCountText: {
// // // // //     color: "#FFFFFF",
// // // // //     fontSize: 14,
// // // // //     fontWeight: "700",
// // // // //   },

// // // // //   selectionTextContainer: {
// // // // //     flex: 1,
// // // // //     marginLeft: 9,
// // // // //   },

// // // // //   selectionTitle: {
// // // // //     fontSize: 13,
// // // // //     fontWeight: "700",
// // // // //     color: "#0F172A",
// // // // //   },

// // // // //   selectionSubtitle: {
// // // // //     fontSize: 11,
// // // // //     color: "#64748B",
// // // // //     marginTop: 2,
// // // // //   },

// // // // //   selectionActions: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     marginLeft: 8,
// // // // //   },

// // // // //   clearButton: {
// // // // //     width: 36,
// // // // //     height: 36,
// // // // //     borderRadius: 18,
// // // // //     alignItems: "center",
// // // // //     justifyContent: "center",
// // // // //     backgroundColor: "#F1F5F9",
// // // // //     marginRight: 6,
// // // // //   },

// // // // //   continueButton: {
// // // // //     height: 36,
// // // // //     paddingHorizontal: 12,
// // // // //     borderRadius: 9,
// // // // //     backgroundColor: PRIMARY_COLOR,
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     justifyContent: "center",
// // // // //   },

// // // // //   continueButtonText: {
// // // // //     color: "#FFFFFF",
// // // // //     fontSize: 12,
// // // // //     fontWeight: "700",
// // // // //     marginRight: 5,
// // // // //   },

// // // // //   // LOADING
// // // // //   centerContainer: {
// // // // //     flex: 1,
// // // // //     justifyContent: "center",
// // // // //     alignItems: "center",
// // // // //     padding: 24,
// // // // //   },

// // // // //   loadingText: {
// // // // //     marginTop: 12,
// // // // //     color: "#64748B",
// // // // //     fontSize: 14,
// // // // //     fontWeight: "500",
// // // // //   },

// // // // //   // LIST
// // // // //   listContent: {
// // // // //     paddingHorizontal: 16,
// // // // //     paddingBottom: 40,
// // // // //   },

// // // // //   listContentWithSelection: {
// // // // //     paddingBottom: 60,
// // // // //   },

// // // // //   // CARD
// // // // //   card: {
// // // // //     backgroundColor: "#FFFFFF",
// // // // //     borderRadius: 16,
// // // // //     padding: 16,
// // // // //     marginBottom: 16,
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#E2E8F0",
// // // // //     shadowColor: "#0F172A",
// // // // //     shadowOffset: { width: 0, height: 2 },
// // // // //     shadowOpacity: 0.04,
// // // // //     shadowRadius: 8,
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

// // // // //   avatarContainer: {
// // // // //     width: 44,
// // // // //     height: 44,
// // // // //     borderRadius: 22,
// // // // //     backgroundColor: "#EFF6FF",
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#DBEAFE",
// // // // //     alignItems: "center",
// // // // //     justifyContent: "center",
// // // // //   },

// // // // //   avatarText: {
// // // // //     fontSize: 18,
// // // // //     fontWeight: "700",
// // // // //     color: PRIMARY_COLOR,
// // // // //   },

// // // // //   headerInfo: {
// // // // //     flex: 1,
// // // // //     marginLeft: 12,
// // // // //     marginRight: 8,
// // // // //   },

// // // // //   tutorName: {
// // // // //     fontSize: 16,
// // // // //     fontWeight: "700",
// // // // //     color: "#0F172A",
// // // // //   },

// // // // //   ratingRow: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     marginTop: 2,
// // // // //   },

// // // // //   ratingVal: {
// // // // //     fontSize: 13,
// // // // //     fontWeight: "700",
// // // // //     color: "#0F172A",
// // // // //     marginLeft: 4,
// // // // //   },

// // // // //   reviewCount: {
// // // // //     fontSize: 13,
// // // // //     color: "#64748B",
// // // // //     marginLeft: 4,
// // // // //   },

// // // // //   // CHECKBOX
// // // // //   checkbox: {
// // // // //     width: 26,
// // // // //     height: 26,
// // // // //     borderRadius: 13,
// // // // //     borderWidth: 2,
// // // // //     borderColor: "#CBD5E1",
// // // // //     alignItems: "center",
// // // // //     justifyContent: "center",
// // // // //   },

// // // // //   checkboxSelected: {
// // // // //     backgroundColor: PRIMARY_COLOR,
// // // // //     borderColor: PRIMARY_COLOR,
// // // // //   },

// // // // //   // TUTOR INFO
// // // // //   tutorInfoRow: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     marginTop: 12,
// // // // //     paddingTop: 10,
// // // // //     borderTopWidth: 1,
// // // // //     borderTopColor: "#F1F5F9",
// // // // //   },

// // // // //   infoItem: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     flex: 1,
// // // // //     marginRight: 8,
// // // // //   },

// // // // //   infoText: {
// // // // //     flex: 1,
// // // // //     fontSize: 12,
// // // // //     color: "#475569",
// // // // //     marginLeft: 5,
// // // // //   },

// // // // //   // LAB / LANGUAGES / PREVIOUS TEACHERS
// // // // //   labRow: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     marginTop: 10,
// // // // //   },

// // // // //   labText: {
// // // // //     fontSize: 12,
// // // // //     fontWeight: "600",
// // // // //     marginLeft: 6,
// // // // //   },

// // // // //   chipsSection: {
// // // // //     marginTop: 10,
// // // // //   },

// // // // //   chipsLabel: {
// // // // //     fontSize: 11,
// // // // //     fontWeight: "700",
// // // // //     color: "#64748B",
// // // // //     textTransform: "uppercase",
// // // // //     marginBottom: 5,
// // // // //   },

// // // // //   chipsWrap: {
// // // // //     flexDirection: "row",
// // // // //     flexWrap: "wrap",
// // // // //   },

// // // // //   languageChip: {
// // // // //     backgroundColor: "#EFF6FF",
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#DBEAFE",
// // // // //     borderRadius: 8,
// // // // //     paddingHorizontal: 8,
// // // // //     paddingVertical: 4,
// // // // //     marginRight: 6,
// // // // //     marginBottom: 6,
// // // // //   },

// // // // //   languageChipText: {
// // // // //     fontSize: 11,
// // // // //     fontWeight: "600",
// // // // //     color: "#1D4ED8",
// // // // //   },

// // // // //   previousTeacherRow: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     marginTop: 3,
// // // // //   },

// // // // //   previousTeacherText: {
// // // // //     flex: 1,
// // // // //     fontSize: 12,
// // // // //     color: "#475569",
// // // // //     marginLeft: 5,
// // // // //   },

// // // // //   moreText: {
// // // // //     fontSize: 11,
// // // // //     color: "#94A3B8",
// // // // //     marginTop: 3,
// // // // //   },

// // // // //   // FEE
// // // // //   feeRow: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     marginTop: 10,
// // // // //   },

// // // // //   feeText: {
// // // // //     fontSize: 13,
// // // // //     fontWeight: "700",
// // // // //     color: PRIMARY_COLOR,
// // // // //     marginLeft: 6,
// // // // //   },

// // // // //   // LOCATION
// // // // //   locationContainer: {
// // // // //     marginTop: 9,
// // // // //     paddingTop: 9,
// // // // //     borderTopWidth: 1,
// // // // //     borderTopColor: "#F1F5F9",
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     justifyContent: "space-between",
// // // // //   },

// // // // //   metaRow: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     flex: 1,
// // // // //     marginRight: 8,
// // // // //   },

// // // // //   metaText: {
// // // // //     flex: 1,
// // // // //     fontSize: 12,
// // // // //     color: "#475569",
// // // // //     marginLeft: 6,
// // // // //   },

// // // // //   modeBadge: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     paddingHorizontal: 8,
// // // // //     paddingVertical: 5,
// // // // //     borderRadius: 8,
// // // // //     backgroundColor: "#F0FDFA",
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#CCFBF1",
// // // // //   },

// // // // //   modeBadgeText: {
// // // // //     fontSize: 10,
// // // // //     fontWeight: "700",
// // // // //     color: "#0F766E",
// // // // //     marginLeft: 4,
// // // // //   },

// // // // //   // LT ROOM
// // // // //   ltRoomCard: {
// // // // //     marginTop: 12,
// // // // //     padding: 12,
// // // // //     borderRadius: 12,
// // // // //     backgroundColor: "#F8FAFC",
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#E2E8F0",
// // // // //   },

// // // // //   ltRoomHeader: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     justifyContent: "space-between",
// // // // //   },

// // // // //   ltRoomTitleRow: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     flex: 1,
// // // // //   },

// // // // //   ltRoomTitle: {
// // // // //     fontSize: 13,
// // // // //     fontWeight: "700",
// // // // //     color: "#0F172A",
// // // // //     marginLeft: 7,
// // // // //   },

// // // // //   ltAvailableBadge: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     paddingHorizontal: 7,
// // // // //     paddingVertical: 4,
// // // // //     borderRadius: 7,
// // // // //     backgroundColor: "#DCFCE7",
// // // // //   },

// // // // //   ltAvailableDot: {
// // // // //     width: 6,
// // // // //     height: 6,
// // // // //     borderRadius: 3,
// // // // //     backgroundColor: "#16A34A",
// // // // //     marginRight: 5,
// // // // //   },

// // // // //   ltAvailableText: {
// // // // //     fontSize: 10,
// // // // //     fontWeight: "700",
// // // // //     color: "#15803D",
// // // // //   },

// // // // //   ltRoomStats: {
// // // // //     flexDirection: "row",
// // // // //     flexWrap: "wrap",
// // // // //     marginTop: 9,
// // // // //   },

// // // // //   ltRoomStat: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     marginRight: 12,
// // // // //     marginTop: 4,
// // // // //   },

// // // // //   ltRoomStatText: {
// // // // //     fontSize: 11,
// // // // //     color: "#64748B",
// // // // //     marginLeft: 4,
// // // // //   },

// // // // //   ltRoomRemainingText: {
// // // // //     fontSize: 11,
// // // // //     fontWeight: "700",
// // // // //     color: PRIMARY_COLOR,
// // // // //     marginLeft: 4,
// // // // //   },

// // // // //   // SLOT
// // // // //   slotCardAvailable: {
// // // // //     borderRadius: 12,
// // // // //     padding: 12,
// // // // //     marginTop: 12,
// // // // //     backgroundColor: "#F0FDF4",
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#DCFCE7",
// // // // //   },

// // // // //   slotHeaderRow: {
// // // // //     flexDirection: "row",
// // // // //     justifyContent: "space-between",
// // // // //     alignItems: "center",
// // // // //   },

// // // // //   statusBadge: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     paddingHorizontal: 8,
// // // // //     paddingVertical: 4,
// // // // //     borderRadius: 6,
// // // // //     backgroundColor: "#DCFCE7",
// // // // //   },

// // // // //   statusDot: {
// // // // //     width: 6,
// // // // //     height: 6,
// // // // //     borderRadius: 3,
// // // // //     marginRight: 6,
// // // // //     backgroundColor: "#16A34A",
// // // // //   },

// // // // //   statusText: {
// // // // //     fontSize: 12,
// // // // //     fontWeight: "600",
// // // // //     color: "#15803D",
// // // // //   },

// // // // //   slotDetailGrid: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     marginTop: 8,
// // // // //   },

// // // // //   slotDetailItem: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     marginRight: 16,
// // // // //   },

// // // // //   slotDetailText: {
// // // // //     fontSize: 13,
// // // // //     fontWeight: "600",
// // // // //     color: "#334155",
// // // // //     marginLeft: 6,
// // // // //   },

// // // // //   availabilityMessage: {
// // // // //     fontSize: 11,
// // // // //     color: "#15803D",
// // // // //     marginTop: 8,
// // // // //     lineHeight: 16,
// // // // //   },

// // // // //   // REQUEST BUTTON
// // // // //   requestButton: {
// // // // //     backgroundColor: PRIMARY_COLOR,
// // // // //     borderRadius: 10,
// // // // //     height: 44,
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     justifyContent: "center",
// // // // //     marginTop: 14,
// // // // //   },

// // // // //   requestButtonSelected: {
// // // // //     backgroundColor: "#15803D",
// // // // //   },

// // // // //   requestButtonText: {
// // // // //     color: "#FFFFFF",
// // // // //     fontSize: 14,
// // // // //     fontWeight: "600",
// // // // //     marginLeft: 6,
// // // // //   },

// // // // //   // EMPTY
// // // // //   emptyContainer: {
// // // // //     alignItems: "center",
// // // // //     justifyContent: "center",
// // // // //     paddingVertical: 48,
// // // // //     paddingHorizontal: 24,
// // // // //   },

// // // // //   emptyIconCircle: {
// // // // //     width: 64,
// // // // //     height: 64,
// // // // //     borderRadius: 32,
// // // // //     backgroundColor: "#F1F5F9",
// // // // //     alignItems: "center",
// // // // //     justifyContent: "center",
// // // // //     marginBottom: 12,
// // // // //   },

// // // // //   emptyTitle: {
// // // // //     fontSize: 16,
// // // // //     fontWeight: "700",
// // // // //     color: "#0F172A",
// // // // //   },

// // // // //   emptySubtext: {
// // // // //     fontSize: 13,
// // // // //     color: "#64748B",
// // // // //     textAlign: "center",
// // // // //     marginTop: 4,
// // // // //     lineHeight: 18,
// // // // //   },

// // // // //   // MODAL
// // // // //   modalOverlay: {
// // // // //     flex: 1,
// // // // //     backgroundColor: "rgba(15, 23, 42, 0.5)",
// // // // //     justifyContent: "center",
// // // // //     padding: 20,
// // // // //   },

// // // // //   modalCard: {
// // // // //     backgroundColor: "#FFFFFF",
// // // // //     borderRadius: 20,
// // // // //     maxHeight: "88%",
// // // // //     shadowColor: "#000",
// // // // //     shadowOffset: { width: 0, height: 10 },
// // // // //     shadowOpacity: 0.15,
// // // // //     shadowRadius: 20,
// // // // //     elevation: 10,
// // // // //     overflow: "hidden",
// // // // //   },

// // // // //   modalHeader: {
// // // // //     flexDirection: "row",
// // // // //     justifyContent: "space-between",
// // // // //     alignItems: "center",
// // // // //     paddingHorizontal: 20,
// // // // //     paddingVertical: 16,
// // // // //     borderBottomWidth: 1,
// // // // //     borderBottomColor: "#F1F5F9",
// // // // //   },

// // // // //   modalHeaderTextContainer: {
// // // // //     flex: 1,
// // // // //   },

// // // // //   modalHeaderTitle: {
// // // // //     fontSize: 18,
// // // // //     fontWeight: "700",
// // // // //     color: "#0F172A",
// // // // //   },

// // // // //   modalHeaderSubtitle: {
// // // // //     fontSize: 12,
// // // // //     color: "#64748B",
// // // // //     marginTop: 2,
// // // // //   },

// // // // //   modalCloseButton: {
// // // // //     padding: 4,
// // // // //   },

// // // // //   modalBody: {
// // // // //     padding: 20,
// // // // //   },

// // // // //   // SELECTED TUTORS
// // // // //   selectedTutorsContainer: {
// // // // //     marginBottom: 16,
// // // // //   },

// // // // //   selectedTutorRow: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     backgroundColor: "#F8FAFC",
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#E2E8F0",
// // // // //     borderRadius: 10,
// // // // //     padding: 9,
// // // // //     marginBottom: 7,
// // // // //   },

// // // // //   selectedTutorAvatar: {
// // // // //     width: 34,
// // // // //     height: 34,
// // // // //     borderRadius: 17,
// // // // //     backgroundColor: "#EFF6FF",
// // // // //     alignItems: "center",
// // // // //     justifyContent: "center",
// // // // //   },

// // // // //   selectedTutorAvatarText: {
// // // // //     fontSize: 14,
// // // // //     fontWeight: "700",
// // // // //     color: PRIMARY_COLOR,
// // // // //   },

// // // // //   selectedTutorInfo: {
// // // // //     flex: 1,
// // // // //     marginLeft: 9,
// // // // //   },

// // // // //   selectedTutorName: {
// // // // //     fontSize: 13,
// // // // //     fontWeight: "700",
// // // // //     color: "#0F172A",
// // // // //   },

// // // // //   selectedTutorDetails: {
// // // // //     fontSize: 11,
// // // // //     color: "#64748B",
// // // // //     marginTop: 2,
// // // // //   },

// // // // //   selectedTutorRoom: {
// // // // //     fontSize: 10,
// // // // //     fontWeight: "600",
// // // // //     color: PRIMARY_COLOR,
// // // // //     marginTop: 2,
// // // // //   },

// // // // //   removeTutorButton: {
// // // // //     width: 32,
// // // // //     height: 32,
// // // // //     borderRadius: 16,
// // // // //     backgroundColor: "#E2E8F0",
// // // // //     alignItems: "center",
// // // // //     justifyContent: "center",
// // // // //   },

// // // // //   // SUMMARY
// // // // //   summaryCard: {
// // // // //     backgroundColor: "#F8FAFC",
// // // // //     borderRadius: 12,
// // // // //     padding: 12,
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#E2E8F0",
// // // // //     marginBottom: 16,
// // // // //   },

// // // // //   summaryTitle: {
// // // // //     fontSize: 12,
// // // // //     fontWeight: "700",
// // // // //     color: "#64748B",
// // // // //     textTransform: "uppercase",
// // // // //     marginBottom: 8,
// // // // //   },

// // // // //   summaryRow: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     marginBottom: 4,
// // // // //   },

// // // // //   summaryText: {
// // // // //     fontSize: 13,
// // // // //     fontWeight: "600",
// // // // //     color: "#0F172A",
// // // // //     marginLeft: 8,
// // // // //   },

// // // // //   summaryModeRow: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     marginTop: 6,
// // // // //     paddingTop: 7,
// // // // //     borderTopWidth: 1,
// // // // //     borderTopColor: "#E2E8F0",
// // // // //   },

// // // // //   summaryModeText: {
// // // // //     flex: 1,
// // // // //     fontSize: 12,
// // // // //     fontWeight: "600",
// // // // //     color: "#0F766E",
// // // // //     marginLeft: 8,
// // // // //   },

// // // // //   // INFO NOTICE
// // // // //   infoNotice: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "flex-start",
// // // // //     backgroundColor: "#F0FDFA",
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#CCFBF1",
// // // // //     borderRadius: 10,
// // // // //     padding: 11,
// // // // //     marginBottom: 16,
// // // // //   },

// // // // //   infoNoticeText: {
// // // // //     flex: 1,
// // // // //     fontSize: 12,
// // // // //     lineHeight: 17,
// // // // //     color: "#115E59",
// // // // //     marginLeft: 8,
// // // // //   },

// // // // //   // FORM
// // // // //   fieldLabel: {
// // // // //     fontSize: 13,
// // // // //     fontWeight: "600",
// // // // //     color: "#334155",
// // // // //     marginBottom: 8,
// // // // //   },

// // // // //   segmentedControl: {
// // // // //     flexDirection: "row",
// // // // //     backgroundColor: "#F1F5F9",
// // // // //     borderRadius: 10,
// // // // //     padding: 3,
// // // // //     marginBottom: 16,
// // // // //   },

// // // // //   segmentButton: {
// // // // //     flex: 1,
// // // // //     paddingVertical: 10,
// // // // //     alignItems: "center",
// // // // //     borderRadius: 8,
// // // // //   },

// // // // //   segmentButtonActive: {
// // // // //     backgroundColor: "#FFFFFF",
// // // // //     shadowColor: "#000",
// // // // //     shadowOffset: { width: 0, height: 1 },
// // // // //     shadowOpacity: 0.08,
// // // // //     shadowRadius: 2,
// // // // //     elevation: 1,
// // // // //   },

// // // // //   segmentText: {
// // // // //     fontSize: 13,
// // // // //     fontWeight: "600",
// // // // //     color: "#64748B",
// // // // //   },

// // // // //   segmentTextActive: {
// // // // //     color: PRIMARY_COLOR,
// // // // //   },

// // // // //   // DURATION
// // // // //   durationSection: {
// // // // //     marginBottom: 16,
// // // // //   },

// // // // //   textInputWrapper: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#CBD5E1",
// // // // //     borderRadius: 10,
// // // // //     paddingHorizontal: 12,
// // // // //     height: 44,
// // // // //   },

// // // // //   modalTextInput: {
// // // // //     flex: 1,
// // // // //     fontSize: 14,
// // // // //     color: "#0F172A",
// // // // //   },

// // // // //   unitChipContainer: {
// // // // //     flexDirection: "row",
// // // // //     justifyContent: "space-between",
// // // // //   },

// // // // //   unitChip: {
// // // // //     flex: 1,
// // // // //     paddingVertical: 10,
// // // // //     alignItems: "center",
// // // // //     borderRadius: 8,
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#E2E8F0",
// // // // //     backgroundColor: "#F8FAFC",
// // // // //     marginHorizontal: 3,
// // // // //   },

// // // // //   unitChipSelected: {
// // // // //     borderColor: PRIMARY_COLOR,
// // // // //     backgroundColor: "#EFF6FF",
// // // // //   },

// // // // //   unitChipText: {
// // // // //     fontSize: 12,
// // // // //     fontWeight: "600",
// // // // //     color: "#64748B",
// // // // //   },

// // // // //   unitChipTextSelected: {
// // // // //     color: PRIMARY_COLOR,
// // // // //   },

// // // // //   // MODAL ACTIONS
// // // // //   modalActions: {
// // // // //     marginTop: 8,
// // // // //   },

// // // // //   submitButton: {
// // // // //     backgroundColor: PRIMARY_COLOR,
// // // // //     borderRadius: 10,
// // // // //     minHeight: 46,
// // // // //     paddingHorizontal: 12,
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     justifyContent: "center",
// // // // //   },

// // // // //   submitButtonText: {
// // // // //     color: "#FFFFFF",
// // // // //     fontSize: 14,
// // // // //     fontWeight: "600",
// // // // //   },

// // // // //   disabledButton: {
// // // // //     opacity: 0.6,
// // // // //   },

// // // // //   cancelButton: {
// // // // //     height: 40,
// // // // //     alignItems: "center",
// // // // //     justifyContent: "center",
// // // // //     marginTop: 6,
// // // // //   },

// // // // //   cancelButtonText: {
// // // // //     color: "#64748B",
// // // // //     fontSize: 14,
// // // // //     fontWeight: "600",
// // // // //   },
// // // // // });

// // // // // export default StudentFindTutorNonVisiting;
