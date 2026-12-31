import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  Image,
  ScrollView,
  Alert,
  Modal,
  TextInput,
  StatusBar,
  Platform,
  ActivityIndicator,
} from "react-native";

import Icon from "react-native-vector-icons/MaterialIcons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import ReactNativeBlobUtil from "react-native-blob-util";

import {
  pick,
  types,
  keepLocalCopy,
  isErrorWithCode,
  errorCodes,
} from "@react-native-documents/picker";

import colors from "../utils/colors";
import {BASE_URL, apiFetch} from "../../config/api";
import {
  EditLevelsModal,
  LevelRateFields,
  readLevels,
} from "../../components/TeachingLevels";
import {
  EditExtraSkillsModal,
  ExtraSkillsFields,
  checkExtraSkills,
  extraSkillParts,
} from "../../components/ExtraSkills";
import {
  normalizeTeachingMode,
  resolveApplicableFeeRange,
  teachingModeLabel,
} from "../../services/feeRangeHelper";

const PRIMARY = colors.primary || "#1E8E7E";

// Read the first present numeric field from a list of key aliases.
// Mirrors the _read* helpers in the group's TutorAddSubject.dart so
// every backend spelling of the Visiting / Non-Visiting rates works.
const readRateValue = (source, keys) => {
  for (const key of keys) {
    const value = source?.[key];

    if (value !== undefined && value !== null && value !== "") {
      const number = Number(value);

      if (Number.isFinite(number)) {
        return number;
      }
    }
  }

  return 0;
};

const VISITING_MIN_KEYS = [
  "visiting_min_hourly_rate",
  "visiting_admin_min_hourly_rate",
  "visiting_admin_set_min_hourly_rate",
  "visitingAdminSetMinHourlyRate",
  "visitingMinRate",
  "VisitingMinRate",
];

const VISITING_MAX_KEYS = [
  "visiting_max_hourly_rate",
  "visiting_admin_max_hourly_rate",
  "visiting_admin_set_max_hourly_rate",
  "visitingAdminSetMaxHourlyRate",
  "visitingMaxRate",
  "VisitingMaxRate",
];

const NON_VISITING_MIN_KEYS = [
  "non_visiting_min_hourly_rate",
  "non_visiting_admin_min_hourly_rate",
  "non_visiting_admin_set_min_hourly_rate",
  "nonVisitingAdminSetMinHourlyRate",
  "nonVisitingMinRate",
  "NonVisitingMinRate",
];

const NON_VISITING_MAX_KEYS = [
  "non_visiting_max_hourly_rate",
  "non_visiting_admin_max_hourly_rate",
  "non_visiting_admin_set_max_hourly_rate",
  "nonVisitingAdminSetMaxHourlyRate",
  "nonVisitingMaxRate",
  "NonVisitingMaxRate",
];

const TutorAddSubject = ({ navigation }) => {
  // =========================================================
  // COURSES
  // =========================================================

  const [myCourses, setMyCourses] = useState([]);
  const [totalCourses, setTotalCourses] = useState(0);
  const [availableCourses, setAvailableCourses] = useState([]);
  const [showCourses, setShowCourses] = useState(false);

  // =========================================================
  // MODAL
  // =========================================================

  const [gradeModalVisible, setGradeModalVisible] = useState(false);
  const [selectedCourse, setSelectedCourse] = useState(null);

  // =========================================================
  // COURSE DETAILS
  // =========================================================

  const [grade, setGrade] = useState("");
  const [institute, setInstitute] = useState("");
  const [experienceYears, setExperienceYears] = useState("");
  const [levelValues, setLevelValues] = useState({});
  const [levelRanges, setLevelRanges] = useState([]);
  const [courseLevels, setCourseLevels] = useState([]);
  const [editingCourse, setEditingCourse] = useState(null);

  // Optional extra skills: of the form, saved ones, and the subject being edited.
  const [extraSkills, setExtraSkills] = useState([]);
  const [savedExtraSkills, setSavedExtraSkills] = useState([]);
  const [editingSkillsCourse, setEditingSkillsCourse] = useState(null);
  const [previousTeacher, setPreviousTeacher] = useState("");
  const [studyYear, setStudyYear] = useState("");

  // =========================================================
  // PROGRAMMING SUBJECT DETAILS
  //
  // Driven by the Admin course metadata returned from
  // GET /Tutor/course-rate-range/{courseId}
  // (is_programming / has_lab_component).
  // =========================================================

  const [courseIsProgramming, setCourseIsProgramming] =
    useState(false);

  const [courseHasLab, setCourseHasLab] = useState(false);

  const [programmingLanguage, setProgrammingLanguage] =
    useState("");

  const [labCompleted, setLabCompleted] = useState(false);
  const [labAnswered, setLabAnswered] = useState(false);

  // =========================================================
  // PREVIOUS TEACHER INSTITUTE + TRANSCRIPT
  // (required by the updated POST /Tutor/add-courses)
  // =========================================================

  const [previousTeacherInstitute, setPreviousTeacherInstitute] =
    useState("");

  const [transcriptFile, setTranscriptFile] = useState(null);
  const [pickingTranscript, setPickingTranscript] = useState(false);

  // =========================================================
  // ADMIN HOURLY RATE
  // =========================================================

  const [minRate, setMinRate] = useState(null);
  const [maxRate, setMaxRate] = useState(null);

  const [loadingRateRange, setLoadingRateRange] = useState(false);
  const [rateRangeError, setRateRangeError] = useState("");

  // Teaching mode the resolved fee range applies to (Visiting /
  // Non-Visiting). Empty when the mode is unknown.
  const [rateRangeMode, setRateRangeMode] = useState("");

  // =========================================================
  // LOADING
  // =========================================================

  const [saving, setSaving] = useState(false);
  const [loadingCourses, setLoadingCourses] = useState(false);
  const [loadingMyCourses, setLoadingMyCourses] = useState(false);

  useEffect(() => {
    fetchMyCourses();
  }, []);

  // =========================================================
  // HELPERS
  // =========================================================

  const getCourseId = (course) => {
    return (
      course?.course_id ??
      course?.courseId ??
      course?.id
    );
  };

  const getCourseName = (course) => {
    return (
      course?.course_name ||
      course?.courseTitle ||
      course?.course_title ||
      "Course"
    );
  };

  const getResponseData = async (response) => {
    const text = await response.text();

    if (!text) return {};

    try {
      return JSON.parse(text);
    } catch {
      return { message: text };
    }
  };

  const getValue = (value, fallback = "Not available") => {
    if (value === null || value === undefined || value === "") {
      return fallback;
    }

    return String(value);
  };

  const getGradeColor = (g) => {
    switch (String(g || "").toUpperCase()) {
      case "A":
        return "#10B981";
      case "B":
        return "#3B82F6";
      case "C":
        return "#F59E0B";
      case "D":
        return "#EF4444";
      case "F":
        return "#DC2626";
      default:
        return "#64748B";
    }
  };

  const getVerificationColor = (status) => {
    switch (String(status || "").toLowerCase()) {
      case "verified":
      case "approved":
        return "#10B981";

      case "rejected":
      case "failed":
        return "#EF4444";

      case "pending":
        return "#F59E0B";

      default:
        return "#64748B";
    }
  };

  const formatDate = (dateValue) => {
    if (!dateValue) return "Not available";

    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) {
      return String(dateValue);
    }

    return date.toLocaleDateString();
  };

  // =========================================================
  // RESET FORM
  // =========================================================

  const resetForm = () => {
    setSelectedCourse(null);

    setGrade("");
    setInstitute("");
    setExperienceYears("");
    setLevelValues({});
    setLevelRanges([]);

    setPreviousTeacher("");
    setPreviousTeacherInstitute("");
    setStudyYear("");

    setCourseIsProgramming(false);
    setCourseHasLab(false);
    setProgrammingLanguage("");
    setLabCompleted(false);
    setLabAnswered(false);
    setTranscriptFile(null);
    setExtraSkills([]);

    setMinRate(null);
    setMaxRate(null);
    setRateRangeMode("");

    setLoadingRateRange(false);
    setRateRangeError("");
  };

  // =========================================================
  // GET MY COURSES
  // =========================================================

  const fetchMyCourses = async () => {
    try {
      setLoadingMyCourses(true);

      const token = await AsyncStorage.getItem("token");

      if (!token) {
        Alert.alert(
          "Session Expired",
          "Please login again."
        );
        return;
      }

      const res = await apiFetch(
        `${BASE_URL}/Tutor/my-courses`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
        }
      );

      const data = await getResponseData(res);

      console.log("My Courses API Response:", data);

      if (res.ok) {
        const courses = Array.isArray(data.courses)
          ? data.courses
          : [];

        setMyCourses(courses);
        setCourseLevels(data.course_levels ?? []);
        setSavedExtraSkills(data.extra_skills ?? []);

        setTotalCourses(
          data.total_courses ?? courses.length
        );
      } else {
        console.log("My Courses Error:", data);

        Alert.alert(
          "Error",
          data.message || "Unable to load your courses."
        );
      }
    } catch (error) {
      console.log("Fetch My Courses Error:", error);

      Alert.alert(
        "Connection Error",
        "Unable to load your courses. Please try again."
      );
    } finally {
      setLoadingMyCourses(false);
    }
  };

  // =========================================================
  // GET ALL AVAILABLE COURSES
  // =========================================================

  const fetchAllCourses = async () => {
    try {
      setLoadingCourses(true);

      const token = await AsyncStorage.getItem("token");

      if (!token) {
        Alert.alert(
          "Session Expired",
          "Please login again."
        );
        return;
      }

      const res = await apiFetch(
        `${BASE_URL}/Tutor/all-courses`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
        }
      );

      const data = await getResponseData(res);

      if (res.ok) {
        setAvailableCourses(
          Array.isArray(data)
            ? data
            : Array.isArray(data.courses)
            ? data.courses
            : []
        );

        setShowCourses(true);
      } else {
        console.log("All Courses Error:", data);

        Alert.alert(
          "Error",
          data.message || "Unable to load available courses."
        );
      }
    } catch (error) {
      console.log("Fetch All Courses Error:", error);

      Alert.alert(
        "Error",
        "Unable to connect to the server."
      );
    } finally {
      setLoadingCourses(false);
    }
  };

  // =========================================================
  // GET COURSE MINIMUM AND MAXIMUM HOURLY RATE
  // NEW BACKEND API
  // GET: /Tutor/course-rate-range/{courseId}
  // =========================================================

  const fetchCourseRateRange = async (courseId) => {
    try {
      setLoadingRateRange(true);
      setRateRangeError("");

      setMinRate(null);
      setMaxRate(null);
      setRateRangeMode("");

      const token = await AsyncStorage.getItem("token");

      if (!token) {
        setRateRangeError(
          "Your session has expired. Please login again."
        );

        Alert.alert(
          "Session Expired",
          "Please login again."
        );

        return false;
      }

      const res = await apiFetch(
        `${BASE_URL}/Tutor/course-rate-range/${courseId}`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
        }
      );

      const data = await getResponseData(res);

      console.log(
        "Course Rate Range API Response:",
        data
      );

      if (!res.ok) {
        setRateRangeError(
          data.message ||
            "Unable to fetch the hourly rate range."
        );

        return false;
      }

      // BACKEND RESPONSE:
      //
      // {
      //   message: "Course rate range fetched successfully.",
      //   course_id: 1,
      //   course_title: "Programming Fundamentals",
      //   min_hourly_rate: 500,
      //   max_hourly_rate: 2500
      // }

      const minimum = Number(data.min_hourly_rate);
      const maximum = Number(data.max_hourly_rate);

      // VALIDATE API RESPONSE

      if (
        data.min_hourly_rate === null ||
        data.min_hourly_rate === undefined ||
        data.max_hourly_rate === null ||
        data.max_hourly_rate === undefined ||
        !Number.isFinite(minimum) ||
        !Number.isFinite(maximum) ||
        minimum < 0 ||
        maximum < minimum
      ) {
        setRateRangeError(
          "The administrator has not configured a valid rate range for this course."
        );

        return false;
      }

      // =====================================================
      // RESOLVE THE FEE RANGE FOR THIS TUTOR'S TEACHING MODE
      // (ported from the group's TutorAddSubject.dart)
      // =====================================================

      let teachingMode = normalizeTeachingMode(
        data.teaching_mode ?? data.teachingMode ?? "",
      );

      if (!teachingMode) {
        // The rate-range endpoint does not return the tutor's mode,
        // so read it from the profile like the Flutter app does.
        try {
          const profileResponse = await apiFetch(
            `${BASE_URL}/Tutor/my-profile`,
            {
              method: "GET",
              headers: {
                Authorization: `Bearer ${token}`,
                Accept: "application/json",
              },
            },
          );

          const profileData = await getResponseData(profileResponse);

          if (profileResponse.ok) {
            teachingMode = normalizeTeachingMode(
              profileData?.teaching_mode ??
                profileData?.teachingMode ??
                "",
            );
          }
        } catch (profileError) {
          console.log(
            "Teaching Mode Fetch Error:",
            profileError?.message,
          );
        }
      }

      const resolved = resolveApplicableFeeRange({
        teachingMode,
        legacyMin: minimum,
        legacyMax: maximum,
        visitingMin: readRateValue(data, VISITING_MIN_KEYS),
        visitingMax: readRateValue(data, VISITING_MAX_KEYS),
        nonVisitingMin: readRateValue(data, NON_VISITING_MIN_KEYS),
        nonVisitingMax: readRateValue(data, NON_VISITING_MAX_KEYS),
      });

      if (!resolved.isConfigured) {
        const modeSuffix = teachingMode
          ? ` for ${teachingModeLabel(teachingMode)} tutors`
          : "";

        setRateRangeError(
          `Admin hourly rate range is not configured for this course${modeSuffix}.`,
        );

        return false;
      }

      // SAVE ADMIN RATE RANGE

      setLevelRanges(data.levels ?? []);
      setMinRate(resolved.min);
      setMaxRate(resolved.max);
      setRateRangeMode(teachingMode);

      // COURSE TYPE (drives required fields):
      // is_programming  -> Programming Language required
      // has_lab_component -> Lab answer required

      setCourseIsProgramming(
        data.is_programming === true ||
          data.isProgramming === true
      );

      setCourseHasLab(
        data.has_lab_component === true ||
          data.hasLabComponent === true
      );

      console.log("Minimum Hourly Rate:", minimum);
      console.log("Maximum Hourly Rate:", maximum);

      return true;

    } catch (error) {
      console.log(
        "Fetch Course Rate Range Error:",
        error
      );

      setRateRangeError(
        "Unable to connect to the server while fetching the course rate range."
      );

      return false;

    } finally {
      setLoadingRateRange(false);
    }
  };

  // =========================================================
  // OPEN COURSE DETAILS MODAL
  // FETCH RATE RANGE WHEN COURSE IS SELECTED
  // =========================================================

  const openGradeDialog = async (course) => {
    resetForm();

    setSelectedCourse(course);

    setGradeModalVisible(true);

    const courseId = Number(getCourseId(course));

    if (!Number.isInteger(courseId) || courseId <= 0) {
      setRateRangeError(
        "Invalid course ID. Please select the course again."
      );

      return;
    }

    // FETCH ADMIN MINIMUM / MAXIMUM RATE

    await fetchCourseRateRange(courseId);
  };

  // =========================================================
  // CHECKBOXES
  // =========================================================

  const toggleLabCompleted = () => {
    setLabCompleted((previous) => !previous);
    setLabAnswered(true);
  };

  const renderCheckbox = (checked, onPress, label) => (
    <TouchableOpacity
      style={styles.checkboxRow}
      activeOpacity={0.7}
      onPress={onPress}
    >
      <Icon
        name={
          checked
            ? "check-box"
            : "check-box-outline-blank"
        }
        size={25}
        color={checked ? PRIMARY : "#94A3B8"}
      />

      <Text style={styles.checkboxText}>
        {label}
      </Text>
    </TouchableOpacity>
  );

  // =========================================================
  // TRANSCRIPT PICKER
  // Accepts: .pdf, .jpg, .jpeg, .png (as required by backend)
  // =========================================================

  const getMimeTypeFromFileName = (fileName) => {
    const extension = (fileName || "")
      .split(".")
      .pop()
      ?.toLowerCase();

    switch (extension) {
      case "pdf":
        return "application/pdf";
      case "jpg":
      case "jpeg":
        return "image/jpeg";
      case "png":
        return "image/png";
      default:
        return "application/octet-stream";
    }
  };

  const pickTranscript = async () => {
    try {
      setPickingTranscript(true);

      const results = await pick({
        type: [types.pdf, types.images],
        allowMultiSelection: false,
        allowVirtualFiles: false,
      });

      if (!results || results.length === 0) return;

      const file = results[0];

      if (!file.uri) {
        Alert.alert(
          "File Error",
          "Selected file does not have a valid URI."
        );
        return;
      }

      const fileName =
        file.name || `transcript_${Date.now()}.pdf`;

      // VALIDATE EXTENSION (.pdf, .jpg, .jpeg, .png)

      const extension = (fileName.split(".").pop() || "")
        .toLowerCase();

      if (
        !["pdf", "jpg", "jpeg", "png"].includes(extension)
      ) {
        Alert.alert(
          "Invalid File Type",
          "Transcript must be a PDF, JPG, JPEG or PNG file."
        );
        return;
      }

      const copyResults = await keepLocalCopy({
        files: [
          {
            uri: file.uri,
            fileName,
          },
        ],
        destination: "cachesDirectory",
      });

      const copyResult = copyResults?.[0];

      if (!copyResult || copyResult.status !== "success") {
        Alert.alert(
          "File Error",
          copyResult?.copyError ||
            "Unable to prepare selected file."
        );
        return;
      }

      const localUri = copyResult.localUri;

      if (!localUri) {
        Alert.alert(
          "File Error",
          "Local file URI is missing."
        );
        return;
      }

      setTranscriptFile({
        uri: localUri,
        name: fileName,
        type:
          file.type || getMimeTypeFromFileName(fileName),
        size: file.size || 0,
      });
    } catch (error) {
      if (
        isErrorWithCode(error) &&
        error.code === errorCodes.OPERATION_CANCELED
      ) {
        return;
      }

      console.log("TRANSCRIPT PICKER ERROR:", error);

      Alert.alert(
        "File Error",
        error?.message || "Unable to select transcript file."
      );
    } finally {
      setPickingTranscript(false);
    }
  };

  // =========================================================
  // ADD COURSE
  // =========================================================

  const addCourse = async () => {
    if (saving) return;

    if (!selectedCourse) {
      Alert.alert(
        "Error",
        "Please select a course."
      );

      return;
    }

    // COURSE ID

    const courseId = Number(getCourseId(selectedCourse));

    if (!Number.isInteger(courseId) || courseId <= 0) {
      Alert.alert(
        "Invalid Course",
        "Please select a valid course."
      );

      return;
    }

    // GRADE

    const enteredGrade = grade.trim().toUpperCase();

    if (!["A", "B", "C", "D", "F"].includes(enteredGrade)) {
      Alert.alert(
        "Invalid Grade",
        "Please enter A, B, C, D or F."
      );

      return;
    }

    // INSTITUTE

    const enteredInstitute = institute.trim();

    if (!enteredInstitute) {
      Alert.alert(
        "Institute Required",
        "Please enter your institute."
      );

      return;
    }

    if (enteredInstitute.length > 150) {
      Alert.alert(
        "Invalid Institute",
        "Institute name cannot exceed 150 characters."
      );

      return;
    }

    // =====================================================
    // ADMIN RATE RANGE MUST BE FETCHED BEFORE ADDING COURSE
    // =====================================================

    if (loadingRateRange) {
      Alert.alert(
        "Please Wait",
        "Course hourly rate range is still loading."
      );

      return;
    }

    if (
      rateRangeError ||
      minRate === null ||
      maxRate === null ||
      !Number.isFinite(minRate) ||
      !Number.isFinite(maxRate)
    ) {
      Alert.alert(
        "Rate Range Not Available",
        "Please load the course's minimum and maximum hourly rate before saving."
      );

      return;
    }

    // =====================================================
    // LEVELS AND HOURLY RATES
    // =====================================================

    const chosen = readLevels(levelValues, levelRanges, enteredGrade);

    if (chosen.error) {
      Alert.alert("Check Levels", chosen.error);
      return;
    }

    // The lowest level's rate is the subject's base rate.
    const rate = chosen.levels[0].hourlyRate;

    // PREVIOUS TEACHER

    const enteredPreviousTeacher = previousTeacher.trim();

    if (!enteredPreviousTeacher) {
      Alert.alert(
        "Previous Teacher Required",
        "Please enter the name of your previous teacher."
      );

      return;
    }

    if (enteredPreviousTeacher.length > 150) {
      Alert.alert(
        "Invalid Teacher Name",
        "Teacher name cannot exceed 150 characters."
      );

      return;
    }

    // STUDY YEAR

    let enteredStudyYear = null;

    if (studyYear.trim() !== "") {
      const year = Number(studyYear);

      if (
        !Number.isInteger(year) ||
        year < 1900 ||
        year > new Date().getFullYear()
      ) {
        Alert.alert(
          "Invalid Study Year",
          "Please enter a valid study year."
        );

        return;
      }

      enteredStudyYear = year;
    }

    // PREVIOUS TEACHER INSTITUTE
    // (required by the updated backend)

    const enteredPreviousTeacherInstitute =
      previousTeacherInstitute.trim();

    if (!enteredPreviousTeacherInstitute) {
      Alert.alert(
        "Previous Teacher Institute Required",
        "Please enter the institute of your previous teacher."
      );

      return;
    }

    if (enteredPreviousTeacherInstitute.length > 150) {
      Alert.alert(
        "Invalid Institute Name",
        "Institute name cannot exceed 150 characters."
      );

      return;
    }

    // TRANSCRIPT FILE
    // (required by the updated backend)

    if (!transcriptFile?.uri) {
      Alert.alert(
        "Transcript Required",
        "Please upload your transcript / grade sheet (PDF, JPG, JPEG or PNG)."
      );

      return;
    }

    // PROGRAMMING LANGUAGE
    // Required only when the course is a programming course.

    let enteredProgrammingLanguage = null;

    if (courseIsProgramming) {
      enteredProgrammingLanguage = programmingLanguage.trim();

      if (!enteredProgrammingLanguage) {
        Alert.alert(
          "Programming Language Required",
          "Please enter the programming language."
        );

        return;
      }

      if (enteredProgrammingLanguage.length > 100) {
        Alert.alert(
          "Invalid Programming Language",
          "Programming language cannot exceed 100 characters."
        );

        return;
      }
    }

    // LAB ANSWER
    // Required only when the course has a lab component.

    if (courseHasLab && !labAnswered) {
      Alert.alert(
        "Lab Answer Required",
        "Please indicate whether you have completed / attended the lab."
      );

      return;
    }

    const enteredLabCompleted =
      courseHasLab ? labCompleted : null;

    // EXTRA SKILLS (OPTIONAL)

    const extraSkillsError = checkExtraSkills(extraSkills);

    if (extraSkillsError) {
      Alert.alert("Check Extra Skills", extraSkillsError);
      return;
    }

    // =====================================================
    // API REQUEST
    // POST: /Tutor/add-courses
    //
    // Updated backend expects multipart/form-data:
    // AddTutorCoursesDto { Courses: [ TutorCourseItemDto ] }
    // TutorCourseItemDto:
    //   CourseId, Grade, Institute, PreviousTeacher,
    //   PreviousTeacherInstitute, StudyYear, HourlyRate,
    //   ProgrammingLanguage, LabCompleted, TranscriptFile
    // =====================================================

    try {
      setSaving(true);

      const token = await AsyncStorage.getItem("token");

      if (!token) {
        Alert.alert(
          "Session Expired",
          "Please login again."
        );

        return;
      }

      // FORM PARTS (index 0 = first course)

      const formParts = [
        {
          name: "Courses[0].CourseId",
          data: String(courseId),
        },
        {
          name: "Courses[0].Grade",
          data: enteredGrade,
        },
        {
          name: "Courses[0].Institute",
          data: enteredInstitute,
        },
        {
          name: "Courses[0].PreviousTeacher",
          data: enteredPreviousTeacher,
        },
        {
          name: "Courses[0].PreviousTeacherInstitute",
          data: enteredPreviousTeacherInstitute,
        },
        {
          name: "Courses[0].HourlyRate",
          data: String(rate),
        },
      ];

      chosen.levels.forEach((item, index) => {
        formParts.push(
          {name: `Courses[0].Levels[${index}].Level`, data: item.level},
          {name: `Courses[0].Levels[${index}].HourlyRate`, data: String(item.hourlyRate)},
        );
      });

      if (experienceYears !== "") {
        formParts.push({ name: "Courses[0].ExperienceYears", data: experienceYears });
      }

      if (enteredStudyYear !== null) {
        formParts.push({
          name: "Courses[0].StudyYear",
          data: String(enteredStudyYear),
        });
      }

      if (enteredProgrammingLanguage) {
        formParts.push({
          name: "Courses[0].ProgrammingLanguage",
          data: enteredProgrammingLanguage,
        });
      }

      if (enteredLabCompleted !== null) {
        formParts.push({
          name: "Courses[0].LabCompleted",
          data: enteredLabCompleted ? "true" : "false",
        });
      }

      // REQUIRED TRANSCRIPT FILE

      const transcriptPath = transcriptFile.uri.startsWith(
        "file://"
      )
        ? transcriptFile.uri.replace("file://", "")
        : transcriptFile.uri;

      formParts.push({
        name: "Courses[0].TranscriptFile",
        filename: transcriptFile.name || "transcript.pdf",
        type: transcriptFile.type || "application/pdf",
        data: ReactNativeBlobUtil.wrap(transcriptPath),
      });

      formParts.push(
        ...extraSkillParts(extraSkills, "Courses[0].ExtraSkills"),
      );

      console.log(
        "Add Course Request (multipart):",
        "courseId:",
        courseId,
        "grade:",
        enteredGrade,
        "rate:",
        rate
      );

      const res = await ReactNativeBlobUtil.fetch(
        "POST",
        `${BASE_URL}/Tutor/add-courses`,
        {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
          "Content-Type": "multipart/form-data",
        },
        formParts
      );

      const status = res.info().status;

      let data = {};

      try {
        data = res.data ? JSON.parse(res.data) : {};
      } catch (parseError) {
        console.log("ADD COURSE PARSE ERROR:", parseError);
      }

      console.log(
        "Add Course Response:",
        status,
        data
      );

      const ok = status >= 200 && status < 300;

      if (ok) {
        const courseName = getCourseName(selectedCourse);

        setGradeModalVisible(false);
        setShowCourses(false);

        resetForm();

        await fetchMyCourses();

        Alert.alert(
          "Success",
          `${courseName} added successfully.` +
            (data.verification_status
              ? `\n\nVerification Status: ${data.verification_status}\n` +
                `Your transcript will be reviewed by the admin.`
              : "")
        );
      } else {
        if (
          data?.min_rate !== undefined &&
          data?.max_rate !== undefined
        ) {
          Alert.alert(
            "Invalid Hourly Rate",
            data.message ||
              `Allowed rate: Rs. ${data.min_rate} - Rs. ${data.max_rate} / hour.`
          );
        } else {
          Alert.alert(
            "Error",
            data.message ||
              (typeof res.data === "string" && res.data) ||
              "Unable to add course."
          );
        }
      }

    } catch (error) {
      console.log(
        "Add Course Error:",
        error
      );

      Alert.alert(
        "Error",
        "Something went wrong while adding the course."
      );

    } finally {
      setSaving(false);
    }
  };

  // =========================================================
  // RENDER COURSE INFORMATION ROW
  // =========================================================

  const renderDetailRow = (
    icon,
    label,
    value,
    valueColor = "#64748B"
  ) => (
    <View style={styles.informationRow}>
      <Icon
        name={icon}
        size={15}
        color="#64748B"
      />

      <Text style={styles.informationLabel}>
        {label}:
      </Text>

      <Text
        style={[
          styles.informationValue,
          { color: valueColor },
        ]}
      >
        {getValue(value)}
      </Text>
    </View>
  );

  // =========================================================
  // RENDER MY COURSE CARD
  // =========================================================

  const levelsOf = course =>
    courseLevels.find(x => x.course_id === course?.course_id)?.levels;

  const extraSkillsOf = course =>
    savedExtraSkills.filter(x => x.course_id === course?.course_id);

  const renderMyCourseCard = (course, index) => {
    const programming =
      course.is_programming_subject ??
      course.isProgrammingSubject ??
      false;

    const verificationStatus =
      course.grade_verification_status ??
      course.gradeVerificationStatus ??
      "Pending";

    const language =
      course.programming_language ??
      course.programmingLanguage;

    const labValue =
      course.lab_completed ??
      course.labCompleted;

    return (
      <View
        key={course.course_id ?? course.courseId ?? index}
        style={styles.courseCard}
      >
        {/* COURSE HEADER */}

        <View style={styles.cardHeader}>
          <View style={styles.courseIconBox}>
            <Icon
              name="menu-book"
              size={21}
              color={PRIMARY}
            />
          </View>

          <View style={styles.courseInfo}>
            <Text
              style={styles.courseName}
              numberOfLines={2}
            >
              {getCourseName(course)}
            </Text>

            <Text style={styles.courseIdText}>
              Course ID: {course.course_id ?? course.courseId}
            </Text>
          </View>

          <View
            style={[
              styles.gradeBadge,
              {
                backgroundColor:
                  `${getGradeColor(course.grade)}15`,
              },
            ]}
          >
            <Text
              style={[
                styles.gradeText,
                { color: getGradeColor(course.grade) },
              ]}
            >
              Grade {getValue(course.grade, "-")}
            </Text>
          </View>
        </View>

        <View style={styles.cardDivider} />

        {/* BASIC COURSE INFORMATION */}

        <Text style={styles.cardSectionTitle}>
          Course Information
        </Text>

        {renderDetailRow(
          "account-balance",
          "Institute",
          course.institute
        )}

        {course.experience_years != null &&
          renderDetailRow("work-outline", "Experience in this subject", `${course.experience_years} year(s)`)}

        {renderDetailRow(
          "payments",
          "Levels / Rate",
          levelsOf(course)
            ?.map(l => `${l.level}: Rs. ${l.hourly_rate}`)
            .join(", ") ||
            `Beginner: Rs. ${course.hourly_rate ?? course.hourlyRate ?? 0}`,
          "#10B981"
        )}

        {verificationStatus !== "Rejected" && (
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => setEditingCourse(course)}
          >
            <Text style={{color: PRIMARY, fontWeight: "700", paddingVertical: 6}}>
              Edit levels
            </Text>
          </TouchableOpacity>
        )}

        {/* EXTRA SKILLS */}

        {extraSkillsOf(course).length > 0 &&
          renderDetailRow(
            "workspace-premium",
            "Extra Skills",
            extraSkillsOf(course).map(s => s.skill_name).join(", ")
          )}

        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => setEditingSkillsCourse(course)}
        >
          <Text style={{color: PRIMARY, fontWeight: "700", paddingVertical: 6}}>
            {extraSkillsOf(course).length > 0
              ? "Edit extra skills"
              : "Add extra skills"}
          </Text>
        </TouchableOpacity>

        {/* PREVIOUS TEACHER */}

        <View style={styles.cardDivider} />

        <Text style={styles.cardSectionTitle}>
          Previous Teacher Information
        </Text>

        {renderDetailRow(
          "person",
          "Teacher",
          course.previous_teacher ??
            course.previousTeacher
        )}

        {renderDetailRow(
          "account-balance",
          "Teacher Institute",
          course.previous_teacher_institute ??
            course.previousTeacherInstitute
        )}

        {renderDetailRow(
          "calendar-today",
          "Study Year",
          course.study_year ??
            course.studyYear
        )}

        {renderDetailRow(
          "description",
          "Description",
          course.previous_teacher_description ??
            course.previousTeacherDescription
        )}

        {/* PROGRAMMING INFORMATION */}

        <View style={styles.cardDivider} />

        <Text style={styles.cardSectionTitle}>
          Programming Information
        </Text>

        {renderDetailRow(
          "code",
          "Programming Subject",
          programming ? "Yes" : "No",
          programming ? "#10B981" : "#64748B"
        )}

        {programming && (
          <>
            {renderDetailRow(
              "code",
              "Programming Language",
              language
            )}

            {renderDetailRow(
              "science",
              "Lab Completed",
              labValue === true
                ? "Yes"
                : labValue === false
                ? "No"
                : "Not available",
              labValue === true ? "#10B981" : "#F59E0B"
            )}
          </>
        )}

        {/* GRADE VERIFICATION */}

        <View style={styles.cardDivider} />

        <Text style={styles.cardSectionTitle}>
          Grade Verification
        </Text>

        <View style={styles.verificationRow}>
          <Icon
            name="verified-user"
            size={16}
            color={getVerificationColor(verificationStatus)}
          />

          <Text style={styles.informationLabel}>
            Status:
          </Text>

          <View
            style={[
              styles.verificationBadge,
              {
                backgroundColor:
                  `${getVerificationColor(verificationStatus)}15`,
              },
            ]}
          >
            <Text
              style={[
                styles.verificationText,
                {
                  color: getVerificationColor(
                    verificationStatus
                  ),
                },
              ]}
            >
              {verificationStatus}
            </Text>
          </View>
        </View>

        {renderDetailRow(
          "person",
          "Verified By",
          course.verified_by ?? course.verifiedBy
        )}

        {renderDetailRow(
          "event",
          "Verified Date",
          formatDate(
            course.verified_date ?? course.verifiedDate
          )
        )}

        {renderDetailRow(
          "comment",
          "Remarks",
          course.verification_remarks ??
            course.verificationRemarks
        )}
      </View>
    );
  };

  // =========================================================
  // MAIN UI
  // =========================================================

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar
        backgroundColor="#FFFFFF"
        barStyle="dark-content"
      />

      {/* HEADER */}

      <View style={styles.header}>
        <TouchableOpacity
          style={styles.iconBtn}
          activeOpacity={0.7}
          onPress={() => navigation.navigate("TutorDrawer")}
        >
          <Icon
            name="menu"
            size={22}
            color={PRIMARY}
          />
        </TouchableOpacity>

        <View style={styles.headerCenter}>
          <Image
            source={require("../../../assets/images/logo.png")}
            style={styles.logoImage}
            resizeMode="contain"
          />

          <Text style={styles.logoText}>
            House of Tutor
          </Text>
        </View>

        <View style={{ width: 40 }} />
      </View>

      {/* MAIN CONTENT */}

      <View style={styles.content}>
        {!showCourses ? (
          <>
            {/* MY COURSES HEADER */}

            <View style={styles.sectionHeader}>
              <View>
                <Text style={styles.sectionTitle}>
                  My Courses
                </Text>

                <Text style={styles.sectionSubtitle}>
                  Subjects you are currently offering
                </Text>
              </View>

              <View style={styles.countBadge}>
                <Text style={styles.countBadgeText}>
                  {totalCourses}
                </Text>
              </View>
            </View>

            {/* MY COURSES LIST */}

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.scrollList}
            >
              {loadingMyCourses ? (
                <View style={styles.loadingContainer}>
                  <ActivityIndicator
                    size="large"
                    color={PRIMARY}
                  />

                  <Text style={styles.loadingText}>
                    Loading your courses...
                  </Text>
                </View>
              ) : myCourses.length > 0 ? (
                myCourses.map((course, index) =>
                  renderMyCourseCard(course, index)
                )
              ) : (
                <View style={styles.emptyContainer}>
                  <View style={styles.emptyIconCircle}>
                    <Icon
                      name="auto-stories"
                      size={40}
                      color="#94A3B8"
                    />
                  </View>

                  <Text style={styles.emptyTitle}>
                    No Courses Added Yet
                  </Text>

                  <Text style={styles.emptySubtext}>
                    Tap the floating button below to explore
                    available subjects and add them to your
                    tutor profile.
                  </Text>
                </View>
              )}
            </ScrollView>

            {/* FLOATING ADD BUTTON */}

            <TouchableOpacity
              style={styles.floatingBtn}
              activeOpacity={0.85}
              onPress={fetchAllCourses}
              disabled={loadingCourses}
            >
              {loadingCourses ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Icon
                  name="add"
                  size={28}
                  color="#FFFFFF"
                />
              )}
            </TouchableOpacity>
          </>
        ) : (
          <>
            {/* AVAILABLE COURSES HEADER */}

            <View style={styles.sectionHeader}>
              <View>
                <Text style={styles.sectionTitle}>
                  Available Courses
                </Text>

                <Text style={styles.sectionSubtitle}>
                  Select a subject to enter your details
                </Text>
              </View>

              <TouchableOpacity
                style={styles.closeBtn}
                activeOpacity={0.7}
                onPress={() => setShowCourses(false)}
              >
                <Icon
                  name="close"
                  size={20}
                  color="#64748B"
                />
              </TouchableOpacity>
            </View>

            {/* AVAILABLE COURSES */}

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.scrollList}
            >
              {availableCourses.length > 0 ? (
                availableCourses.map((course, index) => (
                  <TouchableOpacity
                    key={getCourseId(course) ?? index}
                    style={styles.availableCard}
                    activeOpacity={0.7}
                    onPress={() => openGradeDialog(course)}
                  >
                    <View style={styles.availableLeft}>
                      <View style={styles.availableIconBox}>
                        <Icon
                          name="add-task"
                          size={20}
                          color={PRIMARY}
                        />
                      </View>

                      <View style={{ flex: 1 }}>
                        <Text
                          style={styles.availableName}
                          numberOfLines={2}
                        >
                          {getCourseName(course)}
                        </Text>

                        {(course.adminSetMinHourlyRate != null ||
                          course.admin_set_min_hourly_rate != null) && (
                          <Text style={styles.availableRate}>
                            Rs.{" "}
                            {course.adminSetMinHourlyRate ??
                              course.admin_set_min_hourly_rate}
                            {" - "}
                            {course.adminSetMaxHourlyRate ??
                              course.admin_set_max_hourly_rate}
                            {" / hour"}
                          </Text>
                        )}
                      </View>
                    </View>

                    <Icon
                      name="chevron-right"
                      size={22}
                      color="#94A3B8"
                    />
                  </TouchableOpacity>
                ))
              ) : (
                <View style={styles.emptyContainer}>
                  <View style={styles.emptyIconCircle}>
                    <Icon
                      name="check-circle-outline"
                      size={40}
                      color="#10B981"
                    />
                  </View>

                  <Text style={styles.emptyTitle}>
                    All Caught Up
                  </Text>

                  <Text style={styles.emptySubtext}>
                    No additional courses are currently available.
                  </Text>
                </View>
              )}
            </ScrollView>
          </>
        )}
      </View>

      {/* =====================================================
          ADD COURSE MODAL
      ====================================================== */}

      <Modal
        visible={gradeModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!saving) {
            setGradeModalVisible(false);
          }
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>
                  Add Subject Details
                </Text>

                <Text
                  style={styles.modalCourseName}
                  numberOfLines={2}
                >
                  {selectedCourse
                    ? getCourseName(selectedCourse)
                    : ""}
                </Text>
              </View>

              {/* GRADE */}

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>
                  Grade Achieved *
                </Text>

                <View style={styles.inputWrapper}>
                  <Icon
                    name="workspace-premium"
                    size={20}
                    color="#64748B"
                    style={styles.inputIcon}
                  />

                  <TextInput
                    style={styles.textInput}
                    placeholder="e.g. A, B, C, D, F"
                    placeholderTextColor="#94A3B8"
                    value={grade}
                    maxLength={1}
                    autoCapitalize="characters"
                    onChangeText={setGrade}
                  />
                </View>
              </View>

              {/* INSTITUTE */}

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>
                  Institute *
                </Text>

                <View style={styles.inputWrapper}>
                  <Icon
                    name="account-balance"
                    size={20}
                    color="#64748B"
                    style={styles.inputIcon}
                  />

                  <TextInput
                    style={styles.textInput}
                    placeholder="e.g. BIIT University"
                    placeholderTextColor="#94A3B8"
                    value={institute}
                    maxLength={150}
                    onChangeText={setInstitute}
                    autoCapitalize="words"
                  />
                </View>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>
                  Years of experience in this subject (optional)
                </Text>

                <View style={styles.inputWrapper}>
                  <Icon
                    name="work-outline"
                    size={20}
                    color="#64748B"
                    style={styles.inputIcon}
                  />

                  <TextInput
                    style={styles.textInput}
                    placeholder="e.g. 2"
                    placeholderTextColor="#94A3B8"
                    value={experienceYears}
                    maxLength={2}
                    keyboardType="number-pad"
                    onChangeText={value => setExperienceYears(value.replace(/[^0-9]/g, ""))}
                  />
                </View>
              </View>

              {/* LEVELS AND HOURLY RATES */}

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>
                  Teaching Levels and Hourly Rate (PKR) *
                </Text>

                {!loadingRateRange && !rateRangeError && (
                  <LevelRateFields
                    ranges={levelRanges}
                    values={levelValues}
                    onChange={setLevelValues}
                    grade={grade}
                    disabled={saving}
                  />
                )}

                {/* RATE RANGE LOADING */}

                {loadingRateRange ? (
                  <View style={styles.rateRangeBox}>
                    <ActivityIndicator
                      size="small"
                      color={PRIMARY}
                    />

                    <Text style={styles.rateRangeText}>
                      Fetching minimum and maximum hourly rate...
                    </Text>
                  </View>
                ) : rateRangeError ? (
                  /* RATE RANGE ERROR */

                  <View style={styles.rateRangeErrorBox}>
                    <Icon
                      name="error-outline"
                      size={17}
                      color="#DC2626"
                    />

                    <View style={{ flex: 1 }}>
                      <Text style={styles.rateRangeErrorText}>
                        {rateRangeError}
                      </Text>

                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => {
                          const courseId = Number(
                            getCourseId(selectedCourse)
                          );

                          if (
                            Number.isInteger(courseId) &&
                            courseId > 0
                          ) {
                            fetchCourseRateRange(courseId);
                          }
                        }}
                        style={styles.retryRateButton}
                      >
                        <Text style={styles.retryRateButtonText}>
                          Retry
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : null}
              </View>

              {/* PREVIOUS TEACHER */}

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>
                  Previous Teacher *
                </Text>

                <View style={styles.inputWrapper}>
                  <Icon
                    name="person"
                    size={20}
                    color="#64748B"
                    style={styles.inputIcon}
                  />

                  <TextInput
                    style={styles.textInput}
                    placeholder="e.g. Sir Munir"
                    placeholderTextColor="#94A3B8"
                    value={previousTeacher}
                    maxLength={150}
                    onChangeText={setPreviousTeacher}
                    autoCapitalize="words"
                  />
                </View>
              </View>

              {/* PREVIOUS TEACHER INSTITUTE */}

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>
                  Previous Teacher Institute *
                </Text>

                <View style={styles.inputWrapper}>
                  <Icon
                    name="account-balance"
                    size={20}
                    color="#64748B"
                    style={styles.inputIcon}
                  />

                  <TextInput
                    style={styles.textInput}
                    placeholder="e.g. NUST, FAST, Punjab College"
                    placeholderTextColor="#94A3B8"
                    value={previousTeacherInstitute}
                    maxLength={150}
                    onChangeText={
                      setPreviousTeacherInstitute
                    }
                    autoCapitalize="words"
                  />
                </View>
              </View>

              {/* TRANSCRIPT / GRADE SHEET */}

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>
                  Transcript / Grade Sheet *
                </Text>

                <Text style={styles.helperText}>
                  PDF, JPG, JPEG or PNG. Required by the
                  admin for grade verification.
                </Text>

                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={pickTranscript}
                  disabled={pickingTranscript}
                  style={[
                    styles.transcriptPickerBox,
                    transcriptFile &&
                      styles.transcriptPickerBoxSelected,
                  ]}
                >
                  <Icon
                    name={
                      transcriptFile
                        ? "check-circle"
                        : "upload-file"
                    }
                    size={22}
                    color={
                      transcriptFile ? PRIMARY : "#64748B"
                    }
                  />

                  <Text
                    style={styles.transcriptPickerText}
                    numberOfLines={2}
                  >
                    {pickingTranscript
                      ? "Opening file picker..."
                      : transcriptFile
                      ? transcriptFile.name
                      : "Tap to upload transcript"}
                  </Text>

                  {transcriptFile ? (
                    <TouchableOpacity
                      onPress={() => setTranscriptFile(null)}
                      hitSlop={8}
                    >
                      <Icon
                        name="close"
                        size={20}
                        color="#DC2626"
                      />
                    </TouchableOpacity>
                  ) : null}
                </TouchableOpacity>
              </View>

              {/* STUDY YEAR */}

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>
                  Study Year (Optional)
                </Text>

                <View style={styles.inputWrapper}>
                  <Icon
                    name="calendar-today"
                    size={20}
                    color="#64748B"
                    style={styles.inputIcon}
                  />

                  <TextInput
                    style={styles.textInput}
                    placeholder="e.g. 2024"
                    placeholderTextColor="#94A3B8"
                    keyboardType="number-pad"
                    value={studyYear}
                    maxLength={4}
                    onChangeText={setStudyYear}
                  />
                </View>
              </View>

              {/* COURSE TYPE
                  (set by the Admin on the course — shown for
                  information; the programming / lab questions
                  below are driven by these flags) */}

              <View style={styles.programmingBox}>
                <Text style={styles.programmingHelper}>
                  {courseIsProgramming
                    ? "This is a programming course — the programming language is required."
                    : "This is a theory course."}
                  {courseHasLab
                    ? " It has a lab component — a lab answer is required."
                    : ""}
                </Text>
              </View>

              {/* PROGRAMMING LANGUAGE
                  (required for programming courses) */}

              {courseIsProgramming && (
                <View style={styles.programmingDetails}>
                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>
                      Programming Language *
                    </Text>

                    <View style={styles.inputWrapper}>
                      <Icon
                        name="code"
                        size={20}
                        color="#64748B"
                        style={styles.inputIcon}
                      />

                      <TextInput
                        style={styles.textInput}
                        placeholder="e.g. Java, C++, Python"
                        placeholderTextColor="#94A3B8"
                        value={programmingLanguage}
                        maxLength={100}
                        onChangeText={
                          setProgrammingLanguage
                        }
                        autoCapitalize="words"
                      />
                    </View>

                    <Text style={styles.helperText}>
                      Enter the exact language name available in the system.
                    </Text>
                  </View>
                </View>
              )}

              {/* LAB ANSWER
                  (required when the course has a lab component) */}

              {courseHasLab && (
                <View style={styles.labBox}>
                  <Text style={styles.labTitle}>
                    Programming Lab *
                  </Text>

                  {renderCheckbox(
                    labCompleted,
                    toggleLabCompleted,
                    "I have completed / attended the lab"
                  )}

                  <Text style={styles.programmingHelper}>
                    Please indicate whether you have completed
                    or attended the practical lab.
                  </Text>
                </View>
              )}

              {/* EXTRA SKILLS (OPTIONAL) */}

              <ExtraSkillsFields
                skills={extraSkills}
                onChange={setExtraSkills}
                disabled={saving}
              />

              {/* BUTTONS */}

              <View style={styles.modalButtons}>
                <TouchableOpacity
                  style={[
                    styles.cancelBtn,
                    saving && styles.disabledButton,
                  ]}
                  activeOpacity={0.7}
                  disabled={saving}
                  onPress={() => setGradeModalVisible(false)}
                >
                  <Text style={styles.cancelText}>
                    Cancel
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.saveBtn,
                    (
                      saving ||
                      loadingRateRange ||
                      !!rateRangeError ||
                      minRate === null ||
                      maxRate === null
                    ) && styles.disabledButton,
                  ]}
                  activeOpacity={0.8}
                  disabled={
                    saving ||
                    loadingRateRange ||
                    !!rateRangeError ||
                    minRate === null ||
                    maxRate === null
                  }
                  onPress={addCourse}
                >
                  {saving ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.saveText}>
                      Save Course
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <EditLevelsModal
        course={editingCourse}
        levels={levelsOf(editingCourse)}
        onClose={() => setEditingCourse(null)}
        onSaved={() => {
          setEditingCourse(null);
          fetchMyCourses();
        }}
      />

      <EditExtraSkillsModal
        course={editingSkillsCourse}
        skills={extraSkillsOf(editingSkillsCourse)}
        onClose={() => setEditingSkillsCourse(null)}
        onSaved={() => {
          setEditingSkillsCourse(null);
          fetchMyCourses();
        }}
      />

      {/* BOTTOM NAVIGATION */}

      <View style={styles.bottomNav}>
        <TouchableOpacity
          style={styles.navItem}
          activeOpacity={0.7}
          onPress={() => navigation.navigate("TutorHome")}
        >
          <Icon
            name="calendar-month"
            size={22}
            color="#94A3B8"
          />

          <Text style={styles.inactiveTab}>
            Schedule
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          activeOpacity={0.7}
          onPress={() =>
            navigation.navigate("TutorStudentRequest")
          }
        >
          <Icon
            name="description"
            size={22}
            color="#94A3B8"
          />

          <Text style={styles.inactiveTab}>
            Request
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          activeOpacity={0.7}
          onPress={() =>
            navigation.navigate("TutorTodayClasses")
          }
        >
          <Icon
            name="school"
            size={22}
            color="#94A3B8"
          />

          <Text style={styles.inactiveTab}>
            Today
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          activeOpacity={0.7}
        >
          <Icon
            name="add-box"
            size={22}
            color={PRIMARY}
          />

          <Text style={styles.activeTab}>
            Add
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

export default TutorAddSubject;

// =============================================================
// STYLES
// =============================================================

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },

  // HEADER

  header: {
    height: 60,
    backgroundColor: "#FFFFFF",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
    ...Platform.select({
      ios: {
        shadowColor: "#0F172A",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 8,
      },
      android: {
        elevation: 2,
      },
    }),
  },

  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: "#F1F5F9",
    justifyContent: "center",
    alignItems: "center",
  },

  headerCenter: {
    flexDirection: "row",
    alignItems: "center",
  },

  logoImage: {
    width: 26,
    height: 26,
    marginRight: 8,
  },

  logoText: {
    fontSize: 16,
    fontWeight: "700",
    color: PRIMARY,
    letterSpacing: -0.3,
  },

  // CONTENT

  content: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 16,
  },

  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },

  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#0F172A",
    letterSpacing: -0.3,
  },

  sectionSubtitle: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2,
  },

  countBadge: {
    backgroundColor: "#EEF2FF",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },

  countBadgeText: {
    fontSize: 12,
    fontWeight: "700",
    color: PRIMARY,
  },

  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#F1F5F9",
    justifyContent: "center",
    alignItems: "center",
  },

  scrollList: {
    paddingBottom: 100,
  },

  loadingContainer: {
    paddingVertical: 50,
    alignItems: "center",
  },

  loadingText: {
    color: "#64748B",
    marginTop: 10,
    fontSize: 13,
  },

  // COURSE CARD

  courseCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    ...Platform.select({
      ios: {
        shadowColor: "#0F172A",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.03,
        shadowRadius: 8,
      },
      android: {
        elevation: 1,
      },
    }),
  },

  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
  },

  courseIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: "#EEF2FF",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },

  courseInfo: {
    flex: 1,
  },

  courseName: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
    marginBottom: 4,
  },

  courseIdText: {
    fontSize: 11,
    color: "#94A3B8",
  },

  gradeBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    marginLeft: 8,
  },

  gradeText: {
    fontSize: 12,
    fontWeight: "700",
  },

  cardDivider: {
    height: 1,
    backgroundColor: "#E2E8F0",
    marginVertical: 13,
  },

  cardSectionTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: "#334155",
    marginBottom: 9,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },

  informationRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 8,
  },

  informationLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#475569",
    marginLeft: 6,
    marginRight: 5,
  },

  informationValue: {
    flex: 1,
    fontSize: 12,
    color: "#64748B",
    lineHeight: 17,
  },

  verificationRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 9,
  },

  verificationBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 7,
    marginLeft: 5,
  },

  verificationText: {
    fontSize: 11,
    fontWeight: "700",
    textTransform: "capitalize",
  },

  // AVAILABLE COURSE

  availableCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  availableLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    marginRight: 10,
  },

  availableIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: "#EEF2FF",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },

  availableName: {
    fontSize: 14,
    fontWeight: "600",
    color: "#1E293B",
    flex: 1,
  },

  availableRate: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 4,
  },

  // EMPTY

  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 48,
    paddingHorizontal: 24,
  },

  emptyIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: "#F1F5F9",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
  },

  emptyTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0F172A",
    marginBottom: 6,
  },

  emptySubtext: {
    fontSize: 13,
    color: "#64748B",
    textAlign: "center",
    lineHeight: 18,
  },

  // FLOATING BUTTON

  floatingBtn: {
    position: "absolute",
    right: 20,
    bottom: 80,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: PRIMARY,
    justifyContent: "center",
    alignItems: "center",
    ...Platform.select({
      ios: {
        shadowColor: PRIMARY,
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.35,
        shadowRadius: 10,
      },
      android: {
        elevation: 6,
      },
    }),
  },

  // MODAL

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.6)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },

  modalCard: {
    width: "100%",
    maxHeight: "90%",
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 24,
    ...Platform.select({
      ios: {
        shadowColor: "#0F172A",
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.15,
        shadowRadius: 20,
      },
      android: {
        elevation: 8,
      },
    }),
  },

  modalHeader: {
    marginBottom: 20,
  },

  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#0F172A",
  },

  modalCourseName: {
    fontSize: 14,
    color: PRIMARY,
    fontWeight: "600",
    marginTop: 4,
  },

  // INPUTS

  inputGroup: {
    marginBottom: 16,
  },

  inputLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#475569",
    marginBottom: 6,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },

  inputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 48,
  },

  inputIcon: {
    marginRight: 8,
  },

  textInput: {
    flex: 1,
    fontSize: 15,
    color: "#0F172A",
    fontWeight: "600",
    paddingVertical: 10,
  },

  helperText: {
    fontSize: 11,
    color: "#94A3B8",
    marginTop: 5,
    lineHeight: 16,
  },

  // TRANSCRIPT PICKER

  transcriptPickerBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderStyle: "dashed",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginTop: 7,
  },

  transcriptPickerBoxSelected: {
    borderColor: PRIMARY,
    borderStyle: "solid",
    backgroundColor: "#F0FDFA",
  },

  transcriptPickerText: {
    flex: 1,
    fontSize: 12,
    color: "#475569",
    marginHorizontal: 10,
  },

  // RATE RANGE

  rateRangeBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F1F5F9",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginTop: 7,
  },

  rateRangeText: {
    fontSize: 11,
    color: "#64748B",
    marginLeft: 6,
    fontWeight: "500",
    flex: 1,
  },

  rateRangeErrorBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#FEF2F2",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    marginTop: 7,
    borderWidth: 1,
    borderColor: "#FECACA",
  },

  rateRangeErrorText: {
    fontSize: 11,
    color: "#B91C1C",
    marginLeft: 6,
    fontWeight: "500",
    lineHeight: 16,
  },

  retryRateButton: {
    alignSelf: "flex-start",
    marginTop: 7,
    marginLeft: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: "#FEE2E2",
  },

  retryRateButtonText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#B91C1C",
  },

  // PROGRAMMING

  programmingBox: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },

  programmingDetails: {
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#DCEAE7",
  },

  checkboxRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 36,
  },

  checkboxText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#334155",
    marginLeft: 9,
    flex: 1,
  },

  programmingHelper: {
    fontSize: 11,
    color: "#94A3B8",
    marginLeft: 34,
    marginTop: 3,
    lineHeight: 16,
  },

  labBox: {
    backgroundColor: "#FFFFFF",
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },

  labTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: "#475569",
    marginBottom: 6,
    textTransform: "uppercase",
  },

  // MODAL BUTTONS

  modalButtons: {
    flexDirection: "row",
    marginTop: 8,
    marginBottom: 5,
  },

  cancelBtn: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    backgroundColor: "#F1F5F9",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 6,
  },

  saveBtn: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    backgroundColor: PRIMARY,
    justifyContent: "center",
    alignItems: "center",
    marginLeft: 6,
  },

  disabledButton: {
    opacity: 0.6,
  },

  cancelText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#64748B",
  },

  saveText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#FFFFFF",
  },

  // BOTTOM NAVIGATION

  bottomNav: {
    flexDirection: "row",
    height: 60,
    backgroundColor: "#FFFFFF",
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
  },

  navItem: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },

  inactiveTab: {
    fontSize: 11,
    fontWeight: "500",
    color: "#94A3B8",
    marginTop: 2,
  },

  activeTab: {
    fontSize: 11,
    fontWeight: "700",
    color: PRIMARY,
    marginTop: 2,
  },
});




























































// import React, { useEffect, useState } from "react";
// import {
//   View,
//   Text,
//   StyleSheet,
//   SafeAreaView,
//   TouchableOpacity,
//   Image,
//   ScrollView,
//   Alert,
//   Modal,
//   TextInput,
//   StatusBar,
//   Platform,
//   ActivityIndicator,
// } from "react-native";

// import Icon from "react-native-vector-icons/MaterialIcons";
// import AsyncStorage from "@react-native-async-storage/async-storage";
// import ReactNativeBlobUtil from "react-native-blob-util";

// import {
//   pick,
//   types,
//   keepLocalCopy,
//   isErrorWithCode,
//   errorCodes,
// } from "@react-native-documents/picker";

// import colors from "../utils/colors";
// import {BASE_URL, apiFetch} from "../../config/api";

// const PRIMARY = colors.primary || "#1E8E7E";

// const TutorAddSubject = ({ navigation }) => {
//   // =========================================================
//   // COURSES
//   // =========================================================

//   const [myCourses, setMyCourses] = useState([]);
//   const [totalCourses, setTotalCourses] = useState(0);
//   const [availableCourses, setAvailableCourses] = useState([]);
//   const [showCourses, setShowCourses] = useState(false);

//   // =========================================================
//   // MODAL
//   // =========================================================

//   const [gradeModalVisible, setGradeModalVisible] = useState(false);
//   const [selectedCourse, setSelectedCourse] = useState(null);

//   // =========================================================
//   // COURSE DETAILS
//   // =========================================================

//   const [grade, setGrade] = useState("");
//   const [institute, setInstitute] = useState("");
//   const [hourlyRate, setHourlyRate] = useState("");
//   const [previousTeacher, setPreviousTeacher] = useState("");
//   const [studyYear, setStudyYear] = useState("");

//   // =========================================================
//   // PROGRAMMING SUBJECT DETAILS
//   //
//   // Driven by the Admin course metadata returned from
//   // GET /Tutor/course-rate-range/{courseId}
//   // (is_programming / has_lab_component).
//   // =========================================================

//   const [courseIsProgramming, setCourseIsProgramming] =
//     useState(false);

//   const [courseHasLab, setCourseHasLab] = useState(false);

//   const [programmingLanguage, setProgrammingLanguage] =
//     useState("");

//   const [labCompleted, setLabCompleted] = useState(false);
//   const [labAnswered, setLabAnswered] = useState(false);

//   // =========================================================
//   // PREVIOUS TEACHER INSTITUTE + TRANSCRIPT
//   // (required by the updated POST /Tutor/add-courses)
//   // =========================================================

//   const [previousTeacherInstitute, setPreviousTeacherInstitute] =
//     useState("");

//   const [transcriptFile, setTranscriptFile] = useState(null);
//   const [pickingTranscript, setPickingTranscript] = useState(false);

//   // =========================================================
//   // ADMIN HOURLY RATE
//   // =========================================================

//   const [minRate, setMinRate] = useState(null);
//   const [maxRate, setMaxRate] = useState(null);

//   const [loadingRateRange, setLoadingRateRange] = useState(false);
//   const [rateRangeError, setRateRangeError] = useState("");

//   // =========================================================
//   // LOADING
//   // =========================================================

//   const [saving, setSaving] = useState(false);
//   const [loadingCourses, setLoadingCourses] = useState(false);
//   const [loadingMyCourses, setLoadingMyCourses] = useState(false);

//   useEffect(() => {
//     fetchMyCourses();
//   }, []);

//   // =========================================================
//   // HELPERS
//   // =========================================================

//   const getCourseId = (course) => {
//     return (
//       course?.course_id ??
//       course?.courseId ??
//       course?.id
//     );
//   };

//   const getCourseName = (course) => {
//     return (
//       course?.course_name ||
//       course?.courseTitle ||
//       course?.course_title ||
//       "Course"
//     );
//   };

//   const getResponseData = async (response) => {
//     const text = await response.text();

//     if (!text) return {};

//     try {
//       return JSON.parse(text);
//     } catch {
//       return { message: text };
//     }
//   };

//   const getValue = (value, fallback = "Not available") => {
//     if (value === null || value === undefined || value === "") {
//       return fallback;
//     }

//     return String(value);
//   };

//   const getGradeColor = (g) => {
//     switch (String(g || "").toUpperCase()) {
//       case "A":
//         return "#10B981";
//       case "B":
//         return "#3B82F6";
//       case "C":
//         return "#F59E0B";
//       case "D":
//         return "#EF4444";
//       case "F":
//         return "#DC2626";
//       default:
//         return "#64748B";
//     }
//   };

//   const getVerificationColor = (status) => {
//     switch (String(status || "").toLowerCase()) {
//       case "verified":
//       case "approved":
//         return "#10B981";

//       case "rejected":
//       case "failed":
//         return "#EF4444";

//       case "pending":
//         return "#F59E0B";

//       default:
//         return "#64748B";
//     }
//   };

//   const formatDate = (dateValue) => {
//     if (!dateValue) return "Not available";

//     const date = new Date(dateValue);

//     if (Number.isNaN(date.getTime())) {
//       return String(dateValue);
//     }

//     return date.toLocaleDateString();
//   };

//   // =========================================================
//   // RESET FORM
//   // =========================================================

//   const resetForm = () => {
//     setSelectedCourse(null);

//     setGrade("");
//     setInstitute("");
//     setHourlyRate("");

//     setPreviousTeacher("");
//     setPreviousTeacherInstitute("");
//     setStudyYear("");

//     setCourseIsProgramming(false);
//     setCourseHasLab(false);
//     setProgrammingLanguage("");
//     setLabCompleted(false);
//     setLabAnswered(false);
//     setTranscriptFile(null);

//     setMinRate(null);
//     setMaxRate(null);

//     setLoadingRateRange(false);
//     setRateRangeError("");
//   };

//   // =========================================================
//   // GET MY COURSES
//   // =========================================================

//   const fetchMyCourses = async () => {
//     try {
//       setLoadingMyCourses(true);

//       const token = await AsyncStorage.getItem("token");

//       if (!token) {
//         Alert.alert(
//           "Session Expired",
//           "Please login again."
//         );
//         return;
//       }

//       const res = await apiFetch(
//         `${BASE_URL}/Tutor/my-courses`,
//         {
//           method: "GET",
//           headers: {
//             Authorization: `Bearer ${token}`,
//             Accept: "application/json",
//           },
//         }
//       );

//       const data = await getResponseData(res);

//       console.log("My Courses API Response:", data);

//       if (res.ok) {
//         const courses = Array.isArray(data.courses)
//           ? data.courses
//           : [];

//         setMyCourses(courses);

//         setTotalCourses(
//           data.total_courses ?? courses.length
//         );
//       } else {
//         console.log("My Courses Error:", data);

//         Alert.alert(
//           "Error",
//           data.message || "Unable to load your courses."
//         );
//       }
//     } catch (error) {
//       console.log("Fetch My Courses Error:", error);

//       Alert.alert(
//         "Connection Error",
//         "Unable to load your courses. Please try again."
//       );
//     } finally {
//       setLoadingMyCourses(false);
//     }
//   };

//   // =========================================================
//   // GET ALL AVAILABLE COURSES
//   // =========================================================

//   const fetchAllCourses = async () => {
//     try {
//       setLoadingCourses(true);

//       const token = await AsyncStorage.getItem("token");

//       if (!token) {
//         Alert.alert(
//           "Session Expired",
//           "Please login again."
//         );
//         return;
//       }

//       const res = await apiFetch(
//         `${BASE_URL}/Tutor/all-courses`,
//         {
//           method: "GET",
//           headers: {
//             Authorization: `Bearer ${token}`,
//             Accept: "application/json",
//           },
//         }
//       );

//       const data = await getResponseData(res);

//       if (res.ok) {
//         setAvailableCourses(
//           Array.isArray(data)
//             ? data
//             : Array.isArray(data.courses)
//             ? data.courses
//             : []
//         );

//         setShowCourses(true);
//       } else {
//         console.log("All Courses Error:", data);

//         Alert.alert(
//           "Error",
//           data.message || "Unable to load available courses."
//         );
//       }
//     } catch (error) {
//       console.log("Fetch All Courses Error:", error);

//       Alert.alert(
//         "Error",
//         "Unable to connect to the server."
//       );
//     } finally {
//       setLoadingCourses(false);
//     }
//   };

//   // =========================================================
//   // GET COURSE MINIMUM AND MAXIMUM HOURLY RATE
//   // NEW BACKEND API
//   // GET: /Tutor/course-rate-range/{courseId}
//   // =========================================================

//   const fetchCourseRateRange = async (courseId) => {
//     try {
//       setLoadingRateRange(true);
//       setRateRangeError("");

//       setMinRate(null);
//       setMaxRate(null);

//       const token = await AsyncStorage.getItem("token");

//       if (!token) {
//         setRateRangeError(
//           "Your session has expired. Please login again."
//         );

//         Alert.alert(
//           "Session Expired",
//           "Please login again."
//         );

//         return false;
//       }

//       const res = await apiFetch(
//         `${BASE_URL}/Tutor/course-rate-range/${courseId}`,
//         {
//           method: "GET",
//           headers: {
//             Authorization: `Bearer ${token}`,
//             Accept: "application/json",
//           },
//         }
//       );

//       const data = await getResponseData(res);

//       console.log(
//         "Course Rate Range API Response:",
//         data
//       );

//       if (!res.ok) {
//         setRateRangeError(
//           data.message ||
//             "Unable to fetch the hourly rate range."
//         );

//         return false;
//       }

//       // BACKEND RESPONSE:
//       //
//       // {
//       //   message: "Course rate range fetched successfully.",
//       //   course_id: 1,
//       //   course_title: "Programming Fundamentals",
//       //   min_hourly_rate: 500,
//       //   max_hourly_rate: 2500
//       // }

//       const minimum = Number(data.min_hourly_rate);
//       const maximum = Number(data.max_hourly_rate);

//       // VALIDATE API RESPONSE

//       if (
//         data.min_hourly_rate === null ||
//         data.min_hourly_rate === undefined ||
//         data.max_hourly_rate === null ||
//         data.max_hourly_rate === undefined ||
//         !Number.isFinite(minimum) ||
//         !Number.isFinite(maximum) ||
//         minimum < 0 ||
//         maximum < minimum
//       ) {
//         setRateRangeError(
//           "The administrator has not configured a valid rate range for this course."
//         );

//         return false;
//       }

//       // SAVE ADMIN RATE RANGE

//       setMinRate(minimum);
//       setMaxRate(maximum);

//       // COURSE TYPE (drives required fields):
//       // is_programming  -> Programming Language required
//       // has_lab_component -> Lab answer required

//       setCourseIsProgramming(
//         data.is_programming === true ||
//           data.isProgramming === true
//       );

//       setCourseHasLab(
//         data.has_lab_component === true ||
//           data.hasLabComponent === true
//       );

//       console.log("Minimum Hourly Rate:", minimum);
//       console.log("Maximum Hourly Rate:", maximum);

//       return true;

//     } catch (error) {
//       console.log(
//         "Fetch Course Rate Range Error:",
//         error
//       );

//       setRateRangeError(
//         "Unable to connect to the server while fetching the course rate range."
//       );

//       return false;

//     } finally {
//       setLoadingRateRange(false);
//     }
//   };

//   // =========================================================
//   // OPEN COURSE DETAILS MODAL
//   // FETCH RATE RANGE WHEN COURSE IS SELECTED
//   // =========================================================

//   const openGradeDialog = async (course) => {
//     resetForm();

//     setSelectedCourse(course);

//     setGradeModalVisible(true);

//     const courseId = Number(getCourseId(course));

//     if (!Number.isInteger(courseId) || courseId <= 0) {
//       setRateRangeError(
//         "Invalid course ID. Please select the course again."
//       );

//       return;
//     }

//     // FETCH ADMIN MINIMUM / MAXIMUM RATE

//     await fetchCourseRateRange(courseId);
//   };

//   // =========================================================
//   // CHECKBOXES
//   // =========================================================

//   const toggleLabCompleted = () => {
//     setLabCompleted((previous) => !previous);
//     setLabAnswered(true);
//   };

//   const renderCheckbox = (checked, onPress, label) => (
//     <TouchableOpacity
//       style={styles.checkboxRow}
//       activeOpacity={0.7}
//       onPress={onPress}
//     >
//       <Icon
//         name={
//           checked
//             ? "check-box"
//             : "check-box-outline-blank"
//         }
//         size={25}
//         color={checked ? PRIMARY : "#94A3B8"}
//       />

//       <Text style={styles.checkboxText}>
//         {label}
//       </Text>
//     </TouchableOpacity>
//   );

//   // =========================================================
//   // TRANSCRIPT PICKER
//   // Accepts: .pdf, .jpg, .jpeg, .png (as required by backend)
//   // =========================================================

//   const getMimeTypeFromFileName = (fileName) => {
//     const extension = (fileName || "")
//       .split(".")
//       .pop()
//       ?.toLowerCase();

//     switch (extension) {
//       case "pdf":
//         return "application/pdf";
//       case "jpg":
//       case "jpeg":
//         return "image/jpeg";
//       case "png":
//         return "image/png";
//       default:
//         return "application/octet-stream";
//     }
//   };

//   const pickTranscript = async () => {
//     try {
//       setPickingTranscript(true);

//       const results = await pick({
//         type: [types.pdf, types.images],
//         allowMultiSelection: false,
//         allowVirtualFiles: false,
//       });

//       if (!results || results.length === 0) return;

//       const file = results[0];

//       if (!file.uri) {
//         Alert.alert(
//           "File Error",
//           "Selected file does not have a valid URI."
//         );
//         return;
//       }

//       const fileName =
//         file.name || `transcript_${Date.now()}.pdf`;

//       // VALIDATE EXTENSION (.pdf, .jpg, .jpeg, .png)

//       const extension = (fileName.split(".").pop() || "")
//         .toLowerCase();

//       if (
//         !["pdf", "jpg", "jpeg", "png"].includes(extension)
//       ) {
//         Alert.alert(
//           "Invalid File Type",
//           "Transcript must be a PDF, JPG, JPEG or PNG file."
//         );
//         return;
//       }

//       const copyResults = await keepLocalCopy({
//         files: [
//           {
//             uri: file.uri,
//             fileName,
//           },
//         ],
//         destination: "cachesDirectory",
//       });

//       const copyResult = copyResults?.[0];

//       if (!copyResult || copyResult.status !== "success") {
//         Alert.alert(
//           "File Error",
//           copyResult?.copyError ||
//             "Unable to prepare selected file."
//         );
//         return;
//       }

//       const localUri = copyResult.localUri;

//       if (!localUri) {
//         Alert.alert(
//           "File Error",
//           "Local file URI is missing."
//         );
//         return;
//       }

//       setTranscriptFile({
//         uri: localUri,
//         name: fileName,
//         type:
//           file.type || getMimeTypeFromFileName(fileName),
//         size: file.size || 0,
//       });
//     } catch (error) {
//       if (
//         isErrorWithCode(error) &&
//         error.code === errorCodes.OPERATION_CANCELED
//       ) {
//         return;
//       }

//       console.log("TRANSCRIPT PICKER ERROR:", error);

//       Alert.alert(
//         "File Error",
//         error?.message || "Unable to select transcript file."
//       );
//     } finally {
//       setPickingTranscript(false);
//     }
//   };

//   // =========================================================
//   // ADD COURSE
//   // =========================================================

//   const addCourse = async () => {
//     if (saving) return;

//     if (!selectedCourse) {
//       Alert.alert(
//         "Error",
//         "Please select a course."
//       );

//       return;
//     }

//     // COURSE ID

//     const courseId = Number(getCourseId(selectedCourse));

//     if (!Number.isInteger(courseId) || courseId <= 0) {
//       Alert.alert(
//         "Invalid Course",
//         "Please select a valid course."
//       );

//       return;
//     }

//     // GRADE

//     const enteredGrade = grade.trim().toUpperCase();

//     if (!["A", "B", "C", "D", "F"].includes(enteredGrade)) {
//       Alert.alert(
//         "Invalid Grade",
//         "Please enter A, B, C, D or F."
//       );

//       return;
//     }

//     // INSTITUTE

//     const enteredInstitute = institute.trim();

//     if (!enteredInstitute) {
//       Alert.alert(
//         "Institute Required",
//         "Please enter your institute."
//       );

//       return;
//     }

//     if (enteredInstitute.length > 150) {
//       Alert.alert(
//         "Invalid Institute",
//         "Institute name cannot exceed 150 characters."
//       );

//       return;
//     }

//     // =====================================================
//     // ADMIN RATE RANGE MUST BE FETCHED BEFORE ADDING COURSE
//     // =====================================================

//     if (loadingRateRange) {
//       Alert.alert(
//         "Please Wait",
//         "Course hourly rate range is still loading."
//       );

//       return;
//     }

//     if (
//       rateRangeError ||
//       minRate === null ||
//       maxRate === null ||
//       !Number.isFinite(minRate) ||
//       !Number.isFinite(maxRate)
//     ) {
//       Alert.alert(
//         "Rate Range Not Available",
//         "Please load the course's minimum and maximum hourly rate before saving."
//       );

//       return;
//     }

//     // =====================================================
//     // HOURLY RATE
//     // =====================================================

//     const rate = Number(hourlyRate);

//     if (!Number.isFinite(rate) || rate <= 0) {
//       Alert.alert(
//         "Invalid Hourly Rate",
//         "Please enter a valid hourly rate."
//       );

//       return;
//     }

//     // =====================================================
//     // CHECK ADMIN MINIMUM / MAXIMUM RATE
//     // =====================================================

//     if (rate < minRate || rate > maxRate) {
//       Alert.alert(
//         "Invalid Hourly Rate",
//         `You can set hourly rate between Rs. ${minRate} and Rs. ${maxRate}.`
//       );

//       return;
//     }

//     // PREVIOUS TEACHER

//     const enteredPreviousTeacher = previousTeacher.trim();

//     if (!enteredPreviousTeacher) {
//       Alert.alert(
//         "Previous Teacher Required",
//         "Please enter the name of your previous teacher."
//       );

//       return;
//     }

//     if (enteredPreviousTeacher.length > 150) {
//       Alert.alert(
//         "Invalid Teacher Name",
//         "Teacher name cannot exceed 150 characters."
//       );

//       return;
//     }

//     // STUDY YEAR

//     let enteredStudyYear = null;

//     if (studyYear.trim() !== "") {
//       const year = Number(studyYear);

//       if (
//         !Number.isInteger(year) ||
//         year < 1900 ||
//         year > new Date().getFullYear()
//       ) {
//         Alert.alert(
//           "Invalid Study Year",
//           "Please enter a valid study year."
//         );

//         return;
//       }

//       enteredStudyYear = year;
//     }

//     // PREVIOUS TEACHER INSTITUTE
//     // (required by the updated backend)

//     const enteredPreviousTeacherInstitute =
//       previousTeacherInstitute.trim();

//     if (!enteredPreviousTeacherInstitute) {
//       Alert.alert(
//         "Previous Teacher Institute Required",
//         "Please enter the institute of your previous teacher."
//       );

//       return;
//     }

//     if (enteredPreviousTeacherInstitute.length > 150) {
//       Alert.alert(
//         "Invalid Institute Name",
//         "Institute name cannot exceed 150 characters."
//       );

//       return;
//     }

//     // TRANSCRIPT FILE
//     // (required by the updated backend)

//     if (!transcriptFile?.uri) {
//       Alert.alert(
//         "Transcript Required",
//         "Please upload your transcript / grade sheet (PDF, JPG, JPEG or PNG)."
//       );

//       return;
//     }

//     // PROGRAMMING LANGUAGE
//     // Required only when the course is a programming course.

//     let enteredProgrammingLanguage = null;

//     if (courseIsProgramming) {
//       enteredProgrammingLanguage = programmingLanguage.trim();

//       if (!enteredProgrammingLanguage) {
//         Alert.alert(
//           "Programming Language Required",
//           "Please enter the programming language."
//         );

//         return;
//       }

//       if (enteredProgrammingLanguage.length > 100) {
//         Alert.alert(
//           "Invalid Programming Language",
//           "Programming language cannot exceed 100 characters."
//         );

//         return;
//       }
//     }

//     // LAB ANSWER
//     // Required only when the course has a lab component.

//     if (courseHasLab && !labAnswered) {
//       Alert.alert(
//         "Lab Answer Required",
//         "Please indicate whether you have completed / attended the lab."
//       );

//       return;
//     }

//     const enteredLabCompleted =
//       courseHasLab ? labCompleted : null;

//     // =====================================================
//     // API REQUEST
//     // POST: /Tutor/add-courses
//     //
//     // Updated backend expects multipart/form-data:
//     // AddTutorCoursesDto { Courses: [ TutorCourseItemDto ] }
//     // TutorCourseItemDto:
//     //   CourseId, Grade, Institute, PreviousTeacher,
//     //   PreviousTeacherInstitute, StudyYear, HourlyRate,
//     //   ProgrammingLanguage, LabCompleted, TranscriptFile
//     // =====================================================

//     try {
//       setSaving(true);

//       const token = await AsyncStorage.getItem("token");

//       if (!token) {
//         Alert.alert(
//           "Session Expired",
//           "Please login again."
//         );

//         return;
//       }

//       // FORM PARTS (index 0 = first course)

//       const formParts = [
//         {
//           name: "Courses[0].CourseId",
//           data: String(courseId),
//         },
//         {
//           name: "Courses[0].Grade",
//           data: enteredGrade,
//         },
//         {
//           name: "Courses[0].Institute",
//           data: enteredInstitute,
//         },
//         {
//           name: "Courses[0].PreviousTeacher",
//           data: enteredPreviousTeacher,
//         },
//         {
//           name: "Courses[0].PreviousTeacherInstitute",
//           data: enteredPreviousTeacherInstitute,
//         },
//         {
//           name: "Courses[0].HourlyRate",
//           data: String(rate),
//         },
//       ];

//       if (enteredStudyYear !== null) {
//         formParts.push({
//           name: "Courses[0].StudyYear",
//           data: String(enteredStudyYear),
//         });
//       }

//       if (enteredProgrammingLanguage) {
//         formParts.push({
//           name: "Courses[0].ProgrammingLanguage",
//           data: enteredProgrammingLanguage,
//         });
//       }

//       if (enteredLabCompleted !== null) {
//         formParts.push({
//           name: "Courses[0].LabCompleted",
//           data: enteredLabCompleted ? "true" : "false",
//         });
//       }

//       // REQUIRED TRANSCRIPT FILE

//       const transcriptPath = transcriptFile.uri.startsWith(
//         "file://"
//       )
//         ? transcriptFile.uri.replace("file://", "")
//         : transcriptFile.uri;

//       formParts.push({
//         name: "Courses[0].TranscriptFile",
//         filename: transcriptFile.name || "transcript.pdf",
//         type: transcriptFile.type || "application/pdf",
//         data: ReactNativeBlobUtil.wrap(transcriptPath),
//       });

//       console.log(
//         "Add Course Request (multipart):",
//         "courseId:",
//         courseId,
//         "grade:",
//         enteredGrade,
//         "rate:",
//         rate
//       );

//       const res = await ReactNativeBlobUtil.fetch(
//         "POST",
//         `${BASE_URL}/Tutor/add-courses`,
//         {
//           Authorization: `Bearer ${token}`,
//           Accept: "application/json",
//           "Content-Type": "multipart/form-data",
//         },
//         formParts
//       );

//       const status = res.info().status;

//       let data = {};

//       try {
//         data = res.data ? JSON.parse(res.data) : {};
//       } catch (parseError) {
//         console.log("ADD COURSE PARSE ERROR:", parseError);
//       }

//       console.log(
//         "Add Course Response:",
//         status,
//         data
//       );

//       const ok = status >= 200 && status < 300;

//       if (ok) {
//         const courseName = getCourseName(selectedCourse);

//         setGradeModalVisible(false);
//         setShowCourses(false);

//         resetForm();

//         await fetchMyCourses();

//         Alert.alert(
//           "Success",
//           `${courseName} added successfully.` +
//             (data.verification_status
//               ? `\n\nVerification Status: ${data.verification_status}\n` +
//                 `Your transcript will be reviewed by the admin.`
//               : "")
//         );
//       } else {
//         if (
//           data?.min_rate !== undefined &&
//           data?.max_rate !== undefined
//         ) {
//           Alert.alert(
//             "Invalid Hourly Rate",
//             data.message ||
//               `Allowed rate: Rs. ${data.min_rate} - Rs. ${data.max_rate} / hour.`
//           );
//         } else {
//           Alert.alert(
//             "Error",
//             data.message ||
//               (typeof res.data === "string" && res.data) ||
//               "Unable to add course."
//           );
//         }
//       }

//     } catch (error) {
//       console.log(
//         "Add Course Error:",
//         error
//       );

//       Alert.alert(
//         "Error",
//         "Something went wrong while adding the course."
//       );

//     } finally {
//       setSaving(false);
//     }
//   };

//   // =========================================================
//   // RENDER COURSE INFORMATION ROW
//   // =========================================================

//   const renderDetailRow = (
//     icon,
//     label,
//     value,
//     valueColor = "#64748B"
//   ) => (
//     <View style={styles.informationRow}>
//       <Icon
//         name={icon}
//         size={15}
//         color="#64748B"
//       />

//       <Text style={styles.informationLabel}>
//         {label}:
//       </Text>

//       <Text
//         style={[
//           styles.informationValue,
//           { color: valueColor },
//         ]}
//       >
//         {getValue(value)}
//       </Text>
//     </View>
//   );

//   // =========================================================
//   // RENDER MY COURSE CARD
//   // =========================================================

//   const renderMyCourseCard = (course, index) => {
//     const programming =
//       course.is_programming_subject ??
//       course.isProgrammingSubject ??
//       false;

//     const verificationStatus =
//       course.grade_verification_status ??
//       course.gradeVerificationStatus ??
//       "Pending";

//     const language =
//       course.programming_language ??
//       course.programmingLanguage;

//     const labValue =
//       course.lab_completed ??
//       course.labCompleted;

//     return (
//       <View
//         key={course.course_id ?? course.courseId ?? index}
//         style={styles.courseCard}
//       >
//         {/* COURSE HEADER */}

//         <View style={styles.cardHeader}>
//           <View style={styles.courseIconBox}>
//             <Icon
//               name="menu-book"
//               size={21}
//               color={PRIMARY}
//             />
//           </View>

//           <View style={styles.courseInfo}>
//             <Text
//               style={styles.courseName}
//               numberOfLines={2}
//             >
//               {getCourseName(course)}
//             </Text>

//             <Text style={styles.courseIdText}>
//               Course ID: {course.course_id ?? course.courseId}
//             </Text>
//           </View>

//           <View
//             style={[
//               styles.gradeBadge,
//               {
//                 backgroundColor:
//                   `${getGradeColor(course.grade)}15`,
//               },
//             ]}
//           >
//             <Text
//               style={[
//                 styles.gradeText,
//                 { color: getGradeColor(course.grade) },
//               ]}
//             >
//               Grade {getValue(course.grade, "-")}
//             </Text>
//           </View>
//         </View>

//         <View style={styles.cardDivider} />

//         {/* BASIC COURSE INFORMATION */}

//         <Text style={styles.cardSectionTitle}>
//           Course Information
//         </Text>

//         {renderDetailRow(
//           "account-balance",
//           "Institute",
//           course.institute
//         )}

//         {renderDetailRow(
//           "payments",
//           "Hourly Rate",
//           `Rs. ${course.hourly_rate ?? course.hourlyRate ?? 0} / hour`,
//           "#10B981"
//         )}

//         {/* PREVIOUS TEACHER */}

//         <View style={styles.cardDivider} />

//         <Text style={styles.cardSectionTitle}>
//           Previous Teacher Information
//         </Text>

//         {renderDetailRow(
//           "person",
//           "Teacher",
//           course.previous_teacher ??
//             course.previousTeacher
//         )}

//         {renderDetailRow(
//           "account-balance",
//           "Teacher Institute",
//           course.previous_teacher_institute ??
//             course.previousTeacherInstitute
//         )}

//         {renderDetailRow(
//           "calendar-today",
//           "Study Year",
//           course.study_year ??
//             course.studyYear
//         )}

//         {renderDetailRow(
//           "description",
//           "Description",
//           course.previous_teacher_description ??
//             course.previousTeacherDescription
//         )}

//         {/* PROGRAMMING INFORMATION */}

//         <View style={styles.cardDivider} />

//         <Text style={styles.cardSectionTitle}>
//           Programming Information
//         </Text>

//         {renderDetailRow(
//           "code",
//           "Programming Subject",
//           programming ? "Yes" : "No",
//           programming ? "#10B981" : "#64748B"
//         )}

//         {programming && (
//           <>
//             {renderDetailRow(
//               "code",
//               "Programming Language",
//               language
//             )}

//             {renderDetailRow(
//               "science",
//               "Lab Completed",
//               labValue === true
//                 ? "Yes"
//                 : labValue === false
//                 ? "No"
//                 : "Not available",
//               labValue === true ? "#10B981" : "#F59E0B"
//             )}
//           </>
//         )}

//         {/* GRADE VERIFICATION */}

//         <View style={styles.cardDivider} />

//         <Text style={styles.cardSectionTitle}>
//           Grade Verification
//         </Text>

//         <View style={styles.verificationRow}>
//           <Icon
//             name="verified-user"
//             size={16}
//             color={getVerificationColor(verificationStatus)}
//           />

//           <Text style={styles.informationLabel}>
//             Status:
//           </Text>

//           <View
//             style={[
//               styles.verificationBadge,
//               {
//                 backgroundColor:
//                   `${getVerificationColor(verificationStatus)}15`,
//               },
//             ]}
//           >
//             <Text
//               style={[
//                 styles.verificationText,
//                 {
//                   color: getVerificationColor(
//                     verificationStatus
//                   ),
//                 },
//               ]}
//             >
//               {verificationStatus}
//             </Text>
//           </View>
//         </View>

//         {renderDetailRow(
//           "person",
//           "Verified By",
//           course.verified_by ?? course.verifiedBy
//         )}

//         {renderDetailRow(
//           "event",
//           "Verified Date",
//           formatDate(
//             course.verified_date ?? course.verifiedDate
//           )
//         )}

//         {renderDetailRow(
//           "comment",
//           "Remarks",
//           course.verification_remarks ??
//             course.verificationRemarks
//         )}
//       </View>
//     );
//   };

//   // =========================================================
//   // MAIN UI
//   // =========================================================

//   return (
//     <SafeAreaView style={styles.container}>
//       <StatusBar
//         backgroundColor="#FFFFFF"
//         barStyle="dark-content"
//       />

//       {/* HEADER */}

//       <View style={styles.header}>
//         <TouchableOpacity
//           style={styles.iconBtn}
//           activeOpacity={0.7}
//           onPress={() => navigation.navigate("TutorDrawer")}
//         >
//           <Icon
//             name="menu"
//             size={22}
//             color={PRIMARY}
//           />
//         </TouchableOpacity>

//         <View style={styles.headerCenter}>
//           <Image
//             source={require("../../../assets/images/logo.png")}
//             style={styles.logoImage}
//             resizeMode="contain"
//           />

//           <Text style={styles.logoText}>
//             House of Tutor
//           </Text>
//         </View>

//         <View style={{ width: 40 }} />
//       </View>

//       {/* MAIN CONTENT */}

//       <View style={styles.content}>
//         {!showCourses ? (
//           <>
//             {/* MY COURSES HEADER */}

//             <View style={styles.sectionHeader}>
//               <View>
//                 <Text style={styles.sectionTitle}>
//                   My Courses
//                 </Text>

//                 <Text style={styles.sectionSubtitle}>
//                   Subjects you are currently offering
//                 </Text>
//               </View>

//               <View style={styles.countBadge}>
//                 <Text style={styles.countBadgeText}>
//                   {totalCourses}
//                 </Text>
//               </View>
//             </View>

//             {/* MY COURSES LIST */}

//             <ScrollView
//               showsVerticalScrollIndicator={false}
//               contentContainerStyle={styles.scrollList}
//             >
//               {loadingMyCourses ? (
//                 <View style={styles.loadingContainer}>
//                   <ActivityIndicator
//                     size="large"
//                     color={PRIMARY}
//                   />

//                   <Text style={styles.loadingText}>
//                     Loading your courses...
//                   </Text>
//                 </View>
//               ) : myCourses.length > 0 ? (
//                 myCourses.map((course, index) =>
//                   renderMyCourseCard(course, index)
//                 )
//               ) : (
//                 <View style={styles.emptyContainer}>
//                   <View style={styles.emptyIconCircle}>
//                     <Icon
//                       name="auto-stories"
//                       size={40}
//                       color="#94A3B8"
//                     />
//                   </View>

//                   <Text style={styles.emptyTitle}>
//                     No Courses Added Yet
//                   </Text>

//                   <Text style={styles.emptySubtext}>
//                     Tap the floating button below to explore
//                     available subjects and add them to your
//                     tutor profile.
//                   </Text>
//                 </View>
//               )}
//             </ScrollView>

//             {/* FLOATING ADD BUTTON */}

//             <TouchableOpacity
//               style={styles.floatingBtn}
//               activeOpacity={0.85}
//               onPress={fetchAllCourses}
//               disabled={loadingCourses}
//             >
//               {loadingCourses ? (
//                 <ActivityIndicator color="#FFFFFF" />
//               ) : (
//                 <Icon
//                   name="add"
//                   size={28}
//                   color="#FFFFFF"
//                 />
//               )}
//             </TouchableOpacity>
//           </>
//         ) : (
//           <>
//             {/* AVAILABLE COURSES HEADER */}

//             <View style={styles.sectionHeader}>
//               <View>
//                 <Text style={styles.sectionTitle}>
//                   Available Courses
//                 </Text>

//                 <Text style={styles.sectionSubtitle}>
//                   Select a subject to enter your details
//                 </Text>
//               </View>

//               <TouchableOpacity
//                 style={styles.closeBtn}
//                 activeOpacity={0.7}
//                 onPress={() => setShowCourses(false)}
//               >
//                 <Icon
//                   name="close"
//                   size={20}
//                   color="#64748B"
//                 />
//               </TouchableOpacity>
//             </View>

//             {/* AVAILABLE COURSES */}

//             <ScrollView
//               showsVerticalScrollIndicator={false}
//               contentContainerStyle={styles.scrollList}
//             >
//               {availableCourses.length > 0 ? (
//                 availableCourses.map((course, index) => (
//                   <TouchableOpacity
//                     key={getCourseId(course) ?? index}
//                     style={styles.availableCard}
//                     activeOpacity={0.7}
//                     onPress={() => openGradeDialog(course)}
//                   >
//                     <View style={styles.availableLeft}>
//                       <View style={styles.availableIconBox}>
//                         <Icon
//                           name="add-task"
//                           size={20}
//                           color={PRIMARY}
//                         />
//                       </View>

//                       <View style={{ flex: 1 }}>
//                         <Text
//                           style={styles.availableName}
//                           numberOfLines={2}
//                         >
//                           {getCourseName(course)}
//                         </Text>

//                         {(course.adminSetMinHourlyRate != null ||
//                           course.admin_set_min_hourly_rate != null) && (
//                           <Text style={styles.availableRate}>
//                             Rs.{" "}
//                             {course.adminSetMinHourlyRate ??
//                               course.admin_set_min_hourly_rate}
//                             {" - "}
//                             {course.adminSetMaxHourlyRate ??
//                               course.admin_set_max_hourly_rate}
//                             {" / hour"}
//                           </Text>
//                         )}
//                       </View>
//                     </View>

//                     <Icon
//                       name="chevron-right"
//                       size={22}
//                       color="#94A3B8"
//                     />
//                   </TouchableOpacity>
//                 ))
//               ) : (
//                 <View style={styles.emptyContainer}>
//                   <View style={styles.emptyIconCircle}>
//                     <Icon
//                       name="check-circle-outline"
//                       size={40}
//                       color="#10B981"
//                     />
//                   </View>

//                   <Text style={styles.emptyTitle}>
//                     All Caught Up
//                   </Text>

//                   <Text style={styles.emptySubtext}>
//                     No additional courses are currently available.
//                   </Text>
//                 </View>
//               )}
//             </ScrollView>
//           </>
//         )}
//       </View>

//       {/* =====================================================
//           ADD COURSE MODAL
//       ====================================================== */}

//       <Modal
//         visible={gradeModalVisible}
//         transparent
//         animationType="fade"
//         onRequestClose={() => {
//           if (!saving) {
//             setGradeModalVisible(false);
//           }
//         }}
//       >
//         <View style={styles.modalOverlay}>
//           <View style={styles.modalCard}>
//             <ScrollView
//               showsVerticalScrollIndicator={false}
//               keyboardShouldPersistTaps="handled"
//             >
//               <View style={styles.modalHeader}>
//                 <Text style={styles.modalTitle}>
//                   Add Subject Details
//                 </Text>

//                 <Text
//                   style={styles.modalCourseName}
//                   numberOfLines={2}
//                 >
//                   {selectedCourse
//                     ? getCourseName(selectedCourse)
//                     : ""}
//                 </Text>
//               </View>

//               {/* GRADE */}

//               <View style={styles.inputGroup}>
//                 <Text style={styles.inputLabel}>
//                   Grade Achieved *
//                 </Text>

//                 <View style={styles.inputWrapper}>
//                   <Icon
//                     name="workspace-premium"
//                     size={20}
//                     color="#64748B"
//                     style={styles.inputIcon}
//                   />

//                   <TextInput
//                     style={styles.textInput}
//                     placeholder="e.g. A, B, C, D, F"
//                     placeholderTextColor="#94A3B8"
//                     value={grade}
//                     maxLength={1}
//                     autoCapitalize="characters"
//                     onChangeText={setGrade}
//                   />
//                 </View>
//               </View>

//               {/* INSTITUTE */}

//               <View style={styles.inputGroup}>
//                 <Text style={styles.inputLabel}>
//                   Institute *
//                 </Text>

//                 <View style={styles.inputWrapper}>
//                   <Icon
//                     name="account-balance"
//                     size={20}
//                     color="#64748B"
//                     style={styles.inputIcon}
//                   />

//                   <TextInput
//                     style={styles.textInput}
//                     placeholder="e.g. BIIT University"
//                     placeholderTextColor="#94A3B8"
//                     value={institute}
//                     maxLength={150}
//                     onChangeText={setInstitute}
//                     autoCapitalize="words"
//                   />
//                 </View>
//               </View>

//               {/* HOURLY RATE */}

//               <View style={styles.inputGroup}>
//                 <Text style={styles.inputLabel}>
//                   Hourly Rate (PKR) *
//                 </Text>

//                 <View style={styles.inputWrapper}>
//                   <Icon
//                     name="payments"
//                     size={20}
//                     color="#64748B"
//                     style={styles.inputIcon}
//                   />

//                   <TextInput
//                     style={styles.textInput}
//                     placeholder="e.g. 1500"
//                     placeholderTextColor="#94A3B8"
//                     keyboardType="decimal-pad"
//                     value={hourlyRate}
//                     onChangeText={setHourlyRate}
//                   />
//                 </View>

//                 {/* RATE RANGE LOADING */}

//                 {loadingRateRange ? (
//                   <View style={styles.rateRangeBox}>
//                     <ActivityIndicator
//                       size="small"
//                       color={PRIMARY}
//                     />

//                     <Text style={styles.rateRangeText}>
//                       Fetching minimum and maximum hourly rate...
//                     </Text>
//                   </View>
//                 ) : rateRangeError ? (
//                   /* RATE RANGE ERROR */

//                   <View style={styles.rateRangeErrorBox}>
//                     <Icon
//                       name="error-outline"
//                       size={17}
//                       color="#DC2626"
//                     />

//                     <View style={{ flex: 1 }}>
//                       <Text style={styles.rateRangeErrorText}>
//                         {rateRangeError}
//                       </Text>

//                       <TouchableOpacity
//                         activeOpacity={0.7}
//                         onPress={() => {
//                           const courseId = Number(
//                             getCourseId(selectedCourse)
//                           );

//                           if (
//                             Number.isInteger(courseId) &&
//                             courseId > 0
//                           ) {
//                             fetchCourseRateRange(courseId);
//                           }
//                         }}
//                         style={styles.retryRateButton}
//                       >
//                         <Text style={styles.retryRateButtonText}>
//                           Retry
//                         </Text>
//                       </TouchableOpacity>
//                     </View>
//                   </View>
//                 ) : minRate !== null && maxRate !== null ? (
//                   /* SUCCESSFULLY FETCHED RATE RANGE */

//                   <View style={styles.rateRangeBox}>
//                     <Icon
//                       name="info-outline"
//                       size={16}
//                       color="#64748B"
//                     />

//                     <Text style={styles.rateRangeText}>
//                       Allowed rate: Rs. {minRate.toLocaleString()} - Rs.{" "}
//                       {maxRate.toLocaleString()} / hour
//                     </Text>
//                   </View>
//                 ) : null}
//               </View>

//               {/* PREVIOUS TEACHER */}

//               <View style={styles.inputGroup}>
//                 <Text style={styles.inputLabel}>
//                   Previous Teacher *
//                 </Text>

//                 <View style={styles.inputWrapper}>
//                   <Icon
//                     name="person"
//                     size={20}
//                     color="#64748B"
//                     style={styles.inputIcon}
//                   />

//                   <TextInput
//                     style={styles.textInput}
//                     placeholder="e.g. Sir Munir"
//                     placeholderTextColor="#94A3B8"
//                     value={previousTeacher}
//                     maxLength={150}
//                     onChangeText={setPreviousTeacher}
//                     autoCapitalize="words"
//                   />
//                 </View>
//               </View>

//               {/* PREVIOUS TEACHER INSTITUTE */}

//               <View style={styles.inputGroup}>
//                 <Text style={styles.inputLabel}>
//                   Previous Teacher Institute *
//                 </Text>

//                 <View style={styles.inputWrapper}>
//                   <Icon
//                     name="account-balance"
//                     size={20}
//                     color="#64748B"
//                     style={styles.inputIcon}
//                   />

//                   <TextInput
//                     style={styles.textInput}
//                     placeholder="e.g. NUST, FAST, Punjab College"
//                     placeholderTextColor="#94A3B8"
//                     value={previousTeacherInstitute}
//                     maxLength={150}
//                     onChangeText={
//                       setPreviousTeacherInstitute
//                     }
//                     autoCapitalize="words"
//                   />
//                 </View>
//               </View>

//               {/* TRANSCRIPT / GRADE SHEET */}

//               <View style={styles.inputGroup}>
//                 <Text style={styles.inputLabel}>
//                   Transcript / Grade Sheet *
//                 </Text>

//                 <Text style={styles.helperText}>
//                   PDF, JPG, JPEG or PNG. Required by the
//                   admin for grade verification.
//                 </Text>

//                 <TouchableOpacity
//                   activeOpacity={0.7}
//                   onPress={pickTranscript}
//                   disabled={pickingTranscript}
//                   style={[
//                     styles.transcriptPickerBox,
//                     transcriptFile &&
//                       styles.transcriptPickerBoxSelected,
//                   ]}
//                 >
//                   <Icon
//                     name={
//                       transcriptFile
//                         ? "check-circle"
//                         : "upload-file"
//                     }
//                     size={22}
//                     color={
//                       transcriptFile ? PRIMARY : "#64748B"
//                     }
//                   />

//                   <Text
//                     style={styles.transcriptPickerText}
//                     numberOfLines={2}
//                   >
//                     {pickingTranscript
//                       ? "Opening file picker..."
//                       : transcriptFile
//                       ? transcriptFile.name
//                       : "Tap to upload transcript"}
//                   </Text>

//                   {transcriptFile ? (
//                     <TouchableOpacity
//                       onPress={() => setTranscriptFile(null)}
//                       hitSlop={8}
//                     >
//                       <Icon
//                         name="close"
//                         size={20}
//                         color="#DC2626"
//                       />
//                     </TouchableOpacity>
//                   ) : null}
//                 </TouchableOpacity>
//               </View>

//               {/* STUDY YEAR */}

//               <View style={styles.inputGroup}>
//                 <Text style={styles.inputLabel}>
//                   Study Year (Optional)
//                 </Text>

//                 <View style={styles.inputWrapper}>
//                   <Icon
//                     name="calendar-today"
//                     size={20}
//                     color="#64748B"
//                     style={styles.inputIcon}
//                   />

//                   <TextInput
//                     style={styles.textInput}
//                     placeholder="e.g. 2024"
//                     placeholderTextColor="#94A3B8"
//                     keyboardType="number-pad"
//                     value={studyYear}
//                     maxLength={4}
//                     onChangeText={setStudyYear}
//                   />
//                 </View>
//               </View>

//               {/* COURSE TYPE
//                   (set by the Admin on the course — shown for
//                   information; the programming / lab questions
//                   below are driven by these flags) */}

//               <View style={styles.programmingBox}>
//                 <Text style={styles.programmingHelper}>
//                   {courseIsProgramming
//                     ? "This is a programming course — the programming language is required."
//                     : "This is a theory course."}
//                   {courseHasLab
//                     ? " It has a lab component — a lab answer is required."
//                     : ""}
//                 </Text>
//               </View>

//               {/* PROGRAMMING LANGUAGE
//                   (required for programming courses) */}

//               {courseIsProgramming && (
//                 <View style={styles.programmingDetails}>
//                   <View style={styles.inputGroup}>
//                     <Text style={styles.inputLabel}>
//                       Programming Language *
//                     </Text>

//                     <View style={styles.inputWrapper}>
//                       <Icon
//                         name="code"
//                         size={20}
//                         color="#64748B"
//                         style={styles.inputIcon}
//                       />

//                       <TextInput
//                         style={styles.textInput}
//                         placeholder="e.g. Java, C++, Python"
//                         placeholderTextColor="#94A3B8"
//                         value={programmingLanguage}
//                         maxLength={100}
//                         onChangeText={
//                           setProgrammingLanguage
//                         }
//                         autoCapitalize="words"
//                       />
//                     </View>

//                     <Text style={styles.helperText}>
//                       Enter the exact language name available in the system.
//                     </Text>
//                   </View>
//                 </View>
//               )}

//               {/* LAB ANSWER
//                   (required when the course has a lab component) */}

//               {courseHasLab && (
//                 <View style={styles.labBox}>
//                   <Text style={styles.labTitle}>
//                     Programming Lab *
//                   </Text>

//                   {renderCheckbox(
//                     labCompleted,
//                     toggleLabCompleted,
//                     "I have completed / attended the lab"
//                   )}

//                   <Text style={styles.programmingHelper}>
//                     Please indicate whether you have completed
//                     or attended the practical lab.
//                   </Text>
//                 </View>
//               )}

//               {/* BUTTONS */}

//               <View style={styles.modalButtons}>
//                 <TouchableOpacity
//                   style={[
//                     styles.cancelBtn,
//                     saving && styles.disabledButton,
//                   ]}
//                   activeOpacity={0.7}
//                   disabled={saving}
//                   onPress={() => setGradeModalVisible(false)}
//                 >
//                   <Text style={styles.cancelText}>
//                     Cancel
//                   </Text>
//                 </TouchableOpacity>

//                 <TouchableOpacity
//                   style={[
//                     styles.saveBtn,
//                     (
//                       saving ||
//                       loadingRateRange ||
//                       !!rateRangeError ||
//                       minRate === null ||
//                       maxRate === null
//                     ) && styles.disabledButton,
//                   ]}
//                   activeOpacity={0.8}
//                   disabled={
//                     saving ||
//                     loadingRateRange ||
//                     !!rateRangeError ||
//                     minRate === null ||
//                     maxRate === null
//                   }
//                   onPress={addCourse}
//                 >
//                   {saving ? (
//                     <ActivityIndicator color="#FFFFFF" />
//                   ) : (
//                     <Text style={styles.saveText}>
//                       Save Course
//                     </Text>
//                   )}
//                 </TouchableOpacity>
//               </View>
//             </ScrollView>
//           </View>
//         </View>
//       </Modal>

//       {/* BOTTOM NAVIGATION */}

//       <View style={styles.bottomNav}>
//         <TouchableOpacity
//           style={styles.navItem}
//           activeOpacity={0.7}
//           onPress={() => navigation.navigate("TutorHome")}
//         >
//           <Icon
//             name="calendar-month"
//             size={22}
//             color="#94A3B8"
//           />

//           <Text style={styles.inactiveTab}>
//             Schedule
//           </Text>
//         </TouchableOpacity>

//         <TouchableOpacity
//           style={styles.navItem}
//           activeOpacity={0.7}
//           onPress={() =>
//             navigation.navigate("TutorStudentRequest")
//           }
//         >
//           <Icon
//             name="description"
//             size={22}
//             color="#94A3B8"
//           />

//           <Text style={styles.inactiveTab}>
//             Request
//           </Text>
//         </TouchableOpacity>

//         <TouchableOpacity
//           style={styles.navItem}
//           activeOpacity={0.7}
//           onPress={() =>
//             navigation.navigate("TutorTodayClasses")
//           }
//         >
//           <Icon
//             name="school"
//             size={22}
//             color="#94A3B8"
//           />

//           <Text style={styles.inactiveTab}>
//             Today
//           </Text>
//         </TouchableOpacity>

//         <TouchableOpacity
//           style={styles.navItem}
//           activeOpacity={0.7}
//         >
//           <Icon
//             name="add-box"
//             size={22}
//             color={PRIMARY}
//           />

//           <Text style={styles.activeTab}>
//             Add
//           </Text>
//         </TouchableOpacity>
//       </View>
//     </SafeAreaView>
//   );
// };

// export default TutorAddSubject;

// // =============================================================
// // STYLES
// // =============================================================

// const styles = StyleSheet.create({
//   container: {
//     flex: 1,
//     backgroundColor: "#F8FAFC",
//   },

//   // HEADER

//   header: {
//     height: 60,
//     backgroundColor: "#FFFFFF",
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//     paddingHorizontal: 16,
//     borderBottomWidth: 1,
//     borderBottomColor: "#F1F5F9",
//     ...Platform.select({
//       ios: {
//         shadowColor: "#0F172A",
//         shadowOffset: { width: 0, height: 2 },
//         shadowOpacity: 0.04,
//         shadowRadius: 8,
//       },
//       android: {
//         elevation: 2,
//       },
//     }),
//   },

//   iconBtn: {
//     width: 40,
//     height: 40,
//     borderRadius: 10,
//     backgroundColor: "#F1F5F9",
//     justifyContent: "center",
//     alignItems: "center",
//   },

//   headerCenter: {
//     flexDirection: "row",
//     alignItems: "center",
//   },

//   logoImage: {
//     width: 26,
//     height: 26,
//     marginRight: 8,
//   },

//   logoText: {
//     fontSize: 16,
//     fontWeight: "700",
//     color: PRIMARY,
//     letterSpacing: -0.3,
//   },

//   // CONTENT

//   content: {
//     flex: 1,
//     paddingHorizontal: 16,
//     paddingTop: 16,
//   },

//   sectionHeader: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//     alignItems: "center",
//     marginBottom: 16,
//   },

//   sectionTitle: {
//     fontSize: 18,
//     fontWeight: "700",
//     color: "#0F172A",
//     letterSpacing: -0.3,
//   },

//   sectionSubtitle: {
//     fontSize: 12,
//     color: "#64748B",
//     marginTop: 2,
//   },

//   countBadge: {
//     backgroundColor: "#EEF2FF",
//     paddingHorizontal: 10,
//     paddingVertical: 4,
//     borderRadius: 12,
//   },

//   countBadgeText: {
//     fontSize: 12,
//     fontWeight: "700",
//     color: PRIMARY,
//   },

//   closeBtn: {
//     width: 36,
//     height: 36,
//     borderRadius: 18,
//     backgroundColor: "#F1F5F9",
//     justifyContent: "center",
//     alignItems: "center",
//   },

//   scrollList: {
//     paddingBottom: 100,
//   },

//   loadingContainer: {
//     paddingVertical: 50,
//     alignItems: "center",
//   },

//   loadingText: {
//     color: "#64748B",
//     marginTop: 10,
//     fontSize: 13,
//   },

//   // COURSE CARD

//   courseCard: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 16,
//     padding: 16,
//     marginBottom: 12,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     ...Platform.select({
//       ios: {
//         shadowColor: "#0F172A",
//         shadowOffset: { width: 0, height: 2 },
//         shadowOpacity: 0.03,
//         shadowRadius: 8,
//       },
//       android: {
//         elevation: 1,
//       },
//     }),
//   },

//   cardHeader: {
//     flexDirection: "row",
//     alignItems: "center",
//   },

//   courseIconBox: {
//     width: 42,
//     height: 42,
//     borderRadius: 12,
//     backgroundColor: "#EEF2FF",
//     justifyContent: "center",
//     alignItems: "center",
//     marginRight: 12,
//   },

//   courseInfo: {
//     flex: 1,
//   },

//   courseName: {
//     fontSize: 15,
//     fontWeight: "700",
//     color: "#0F172A",
//     marginBottom: 4,
//   },

//   courseIdText: {
//     fontSize: 11,
//     color: "#94A3B8",
//   },

//   gradeBadge: {
//     paddingHorizontal: 10,
//     paddingVertical: 6,
//     borderRadius: 8,
//     marginLeft: 8,
//   },

//   gradeText: {
//     fontSize: 12,
//     fontWeight: "700",
//   },

//   cardDivider: {
//     height: 1,
//     backgroundColor: "#E2E8F0",
//     marginVertical: 13,
//   },

//   cardSectionTitle: {
//     fontSize: 12,
//     fontWeight: "700",
//     color: "#334155",
//     marginBottom: 9,
//     textTransform: "uppercase",
//     letterSpacing: 0.4,
//   },

//   informationRow: {
//     flexDirection: "row",
//     alignItems: "flex-start",
//     marginBottom: 8,
//   },

//   informationLabel: {
//     fontSize: 12,
//     fontWeight: "600",
//     color: "#475569",
//     marginLeft: 6,
//     marginRight: 5,
//   },

//   informationValue: {
//     flex: 1,
//     fontSize: 12,
//     color: "#64748B",
//     lineHeight: 17,
//   },

//   verificationRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     marginBottom: 9,
//   },

//   verificationBadge: {
//     paddingHorizontal: 9,
//     paddingVertical: 4,
//     borderRadius: 7,
//     marginLeft: 5,
//   },

//   verificationText: {
//     fontSize: 11,
//     fontWeight: "700",
//     textTransform: "capitalize",
//   },

//   // AVAILABLE COURSE

//   availableCard: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 14,
//     padding: 16,
//     marginBottom: 10,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//   },

//   availableLeft: {
//     flexDirection: "row",
//     alignItems: "center",
//     flex: 1,
//     marginRight: 10,
//   },

//   availableIconBox: {
//     width: 36,
//     height: 36,
//     borderRadius: 10,
//     backgroundColor: "#EEF2FF",
//     justifyContent: "center",
//     alignItems: "center",
//     marginRight: 12,
//   },

//   availableName: {
//     fontSize: 14,
//     fontWeight: "600",
//     color: "#1E293B",
//     flex: 1,
//   },

//   availableRate: {
//     fontSize: 11,
//     color: "#64748B",
//     marginTop: 4,
//   },

//   // EMPTY

//   emptyContainer: {
//     alignItems: "center",
//     justifyContent: "center",
//     paddingVertical: 48,
//     paddingHorizontal: 24,
//   },

//   emptyIconCircle: {
//     width: 72,
//     height: 72,
//     borderRadius: 36,
//     backgroundColor: "#F1F5F9",
//     justifyContent: "center",
//     alignItems: "center",
//     marginBottom: 16,
//   },

//   emptyTitle: {
//     fontSize: 16,
//     fontWeight: "700",
//     color: "#0F172A",
//     marginBottom: 6,
//   },

//   emptySubtext: {
//     fontSize: 13,
//     color: "#64748B",
//     textAlign: "center",
//     lineHeight: 18,
//   },

//   // FLOATING BUTTON

//   floatingBtn: {
//     position: "absolute",
//     right: 20,
//     bottom: 80,
//     width: 56,
//     height: 56,
//     borderRadius: 28,
//     backgroundColor: PRIMARY,
//     justifyContent: "center",
//     alignItems: "center",
//     ...Platform.select({
//       ios: {
//         shadowColor: PRIMARY,
//         shadowOffset: { width: 0, height: 6 },
//         shadowOpacity: 0.35,
//         shadowRadius: 10,
//       },
//       android: {
//         elevation: 6,
//       },
//     }),
//   },

//   // MODAL

//   modalOverlay: {
//     flex: 1,
//     backgroundColor: "rgba(15, 23, 42, 0.6)",
//     justifyContent: "center",
//     alignItems: "center",
//     padding: 20,
//   },

//   modalCard: {
//     width: "100%",
//     maxHeight: "90%",
//     backgroundColor: "#FFFFFF",
//     borderRadius: 20,
//     padding: 24,
//     ...Platform.select({
//       ios: {
//         shadowColor: "#0F172A",
//         shadowOffset: { width: 0, height: 10 },
//         shadowOpacity: 0.15,
//         shadowRadius: 20,
//       },
//       android: {
//         elevation: 8,
//       },
//     }),
//   },

//   modalHeader: {
//     marginBottom: 20,
//   },

//   modalTitle: {
//     fontSize: 18,
//     fontWeight: "700",
//     color: "#0F172A",
//   },

//   modalCourseName: {
//     fontSize: 14,
//     color: PRIMARY,
//     fontWeight: "600",
//     marginTop: 4,
//   },

//   // INPUTS

//   inputGroup: {
//     marginBottom: 16,
//   },

//   inputLabel: {
//     fontSize: 12,
//     fontWeight: "600",
//     color: "#475569",
//     marginBottom: 6,
//     textTransform: "uppercase",
//     letterSpacing: 0.4,
//   },

//   inputWrapper: {
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: "#F8FAFC",
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     borderRadius: 12,
//     paddingHorizontal: 12,
//     minHeight: 48,
//   },

//   inputIcon: {
//     marginRight: 8,
//   },

//   textInput: {
//     flex: 1,
//     fontSize: 15,
//     color: "#0F172A",
//     fontWeight: "600",
//     paddingVertical: 10,
//   },

//   helperText: {
//     fontSize: 11,
//     color: "#94A3B8",
//     marginTop: 5,
//     lineHeight: 16,
//   },

//   // TRANSCRIPT PICKER

//   transcriptPickerBox: {
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: "#F8FAFC",
//     borderWidth: 1,
//     borderColor: "#CBD5E1",
//     borderStyle: "dashed",
//     borderRadius: 10,
//     paddingHorizontal: 12,
//     paddingVertical: 12,
//     marginTop: 7,
//   },

//   transcriptPickerBoxSelected: {
//     borderColor: PRIMARY,
//     borderStyle: "solid",
//     backgroundColor: "#F0FDFA",
//   },

//   transcriptPickerText: {
//     flex: 1,
//     fontSize: 12,
//     color: "#475569",
//     marginHorizontal: 10,
//   },

//   // RATE RANGE

//   rateRangeBox: {
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: "#F1F5F9",
//     borderRadius: 8,
//     paddingHorizontal: 10,
//     paddingVertical: 8,
//     marginTop: 7,
//   },

//   rateRangeText: {
//     fontSize: 11,
//     color: "#64748B",
//     marginLeft: 6,
//     fontWeight: "500",
//     flex: 1,
//   },

//   rateRangeErrorBox: {
//     flexDirection: "row",
//     alignItems: "flex-start",
//     backgroundColor: "#FEF2F2",
//     borderRadius: 8,
//     paddingHorizontal: 10,
//     paddingVertical: 9,
//     marginTop: 7,
//     borderWidth: 1,
//     borderColor: "#FECACA",
//   },

//   rateRangeErrorText: {
//     fontSize: 11,
//     color: "#B91C1C",
//     marginLeft: 6,
//     fontWeight: "500",
//     lineHeight: 16,
//   },

//   retryRateButton: {
//     alignSelf: "flex-start",
//     marginTop: 7,
//     marginLeft: 6,
//     paddingHorizontal: 12,
//     paddingVertical: 5,
//     borderRadius: 6,
//     backgroundColor: "#FEE2E2",
//   },

//   retryRateButtonText: {
//     fontSize: 11,
//     fontWeight: "700",
//     color: "#B91C1C",
//   },

//   // PROGRAMMING

//   programmingBox: {
//     backgroundColor: "#F8FAFC",
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     borderRadius: 12,
//     padding: 12,
//     marginBottom: 16,
//   },

//   programmingDetails: {
//     backgroundColor: "#F8FAFC",
//     borderRadius: 12,
//     padding: 12,
//     marginBottom: 12,
//     borderWidth: 1,
//     borderColor: "#DCEAE7",
//   },

//   checkboxRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     minHeight: 36,
//   },

//   checkboxText: {
//     fontSize: 13,
//     fontWeight: "600",
//     color: "#334155",
//     marginLeft: 9,
//     flex: 1,
//   },

//   programmingHelper: {
//     fontSize: 11,
//     color: "#94A3B8",
//     marginLeft: 34,
//     marginTop: 3,
//     lineHeight: 16,
//   },

//   labBox: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 10,
//     padding: 10,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//   },

//   labTitle: {
//     fontSize: 12,
//     fontWeight: "700",
//     color: "#475569",
//     marginBottom: 6,
//     textTransform: "uppercase",
//   },

//   // MODAL BUTTONS

//   modalButtons: {
//     flexDirection: "row",
//     marginTop: 8,
//     marginBottom: 5,
//   },

//   cancelBtn: {
//     flex: 1,
//     height: 48,
//     borderRadius: 12,
//     backgroundColor: "#F1F5F9",
//     justifyContent: "center",
//     alignItems: "center",
//     marginRight: 6,
//   },

//   saveBtn: {
//     flex: 1,
//     height: 48,
//     borderRadius: 12,
//     backgroundColor: PRIMARY,
//     justifyContent: "center",
//     alignItems: "center",
//     marginLeft: 6,
//   },

//   disabledButton: {
//     opacity: 0.6,
//   },

//   cancelText: {
//     fontSize: 14,
//     fontWeight: "600",
//     color: "#64748B",
//   },

//   saveText: {
//     fontSize: 14,
//     fontWeight: "700",
//     color: "#FFFFFF",
//   },

//   // BOTTOM NAVIGATION

//   bottomNav: {
//     flexDirection: "row",
//     height: 60,
//     backgroundColor: "#FFFFFF",
//     borderTopWidth: 1,
//     borderTopColor: "#F1F5F9",
//     position: "absolute",
//     bottom: 0,
//     left: 0,
//     right: 0,
//   },

//   navItem: {
//     flex: 1,
//     justifyContent: "center",
//     alignItems: "center",
//   },

//   inactiveTab: {
//     fontSize: 11,
//     fontWeight: "500",
//     color: "#94A3B8",
//     marginTop: 2,
//   },

//   activeTab: {
//     fontSize: 11,
//     fontWeight: "700",
//     color: PRIMARY,
//     marginTop: 2,
//   },
// });


















































// // import React, { useEffect, useState } from "react";
// // import {
// //   View,
// //   Text,
// //   StyleSheet,
// //   SafeAreaView,
// //   TouchableOpacity,
// //   Image,
// //   ScrollView,
// //   Alert,
// //   Modal,
// //   TextInput,
// //   StatusBar,
// //   Platform,
// //   ActivityIndicator,
// // } from "react-native";

// // import Icon from "react-native-vector-icons/MaterialIcons";
// // import AsyncStorage from "@react-native-async-storage/async-storage";
// // import ReactNativeBlobUtil from "react-native-blob-util";

// // import {
// //   pick,
// //   types,
// //   keepLocalCopy,
// //   isErrorWithCode,
// //   errorCodes,
// // } from "@react-native-documents/picker";

// // import colors from "../utils/colors";
// // import { BASE_URL } from "../../config/api";

// // const PRIMARY = colors.primary || "#1E8E7E";

// // const TutorAddSubject = ({ navigation }) => {
// //   // =========================================================
// //   // COURSES
// //   // =========================================================

// //   const [myCourses, setMyCourses] = useState([]);
// //   const [totalCourses, setTotalCourses] = useState(0);
// //   const [availableCourses, setAvailableCourses] = useState([]);
// //   const [showCourses, setShowCourses] = useState(false);

// //   // =========================================================
// //   // MODAL
// //   // =========================================================

// //   const [gradeModalVisible, setGradeModalVisible] = useState(false);
// //   const [selectedCourse, setSelectedCourse] = useState(null);

// //   // =========================================================
// //   // COURSE DETAILS
// //   // =========================================================

// //   const [grade, setGrade] = useState("");
// //   const [institute, setInstitute] = useState("");
// //   const [hourlyRate, setHourlyRate] = useState("");
// //   const [previousTeacher, setPreviousTeacher] = useState("");
// //   const [studyYear, setStudyYear] = useState("");

// //   // =========================================================
// //   // PROGRAMMING SUBJECT DETAILS
// //   //
// //   // Driven by the Admin course metadata returned from
// //   // GET /Tutor/course-rate-range/{courseId}
// //   // (is_programming / has_lab_component).
// //   // =========================================================

// //   const [courseIsProgramming, setCourseIsProgramming] =
// //     useState(false);

// //   const [courseHasLab, setCourseHasLab] = useState(false);

// //   const [programmingLanguage, setProgrammingLanguage] =
// //     useState("");

// //   const [labCompleted, setLabCompleted] = useState(false);
// //   const [labAnswered, setLabAnswered] = useState(false);

// //   // =========================================================
// //   // PREVIOUS TEACHER INSTITUTE + TRANSCRIPT
// //   // (required by the updated POST /Tutor/add-courses)
// //   // =========================================================

// //   const [previousTeacherInstitute, setPreviousTeacherInstitute] =
// //     useState("");

// //   const [transcriptFile, setTranscriptFile] = useState(null);
// //   const [pickingTranscript, setPickingTranscript] = useState(false);

// //   // =========================================================
// //   // ADMIN HOURLY RATE
// //   // =========================================================

// //   const [minRate, setMinRate] = useState(null);
// //   const [maxRate, setMaxRate] = useState(null);

// //   const [loadingRateRange, setLoadingRateRange] = useState(false);
// //   const [rateRangeError, setRateRangeError] = useState("");

// //   // =========================================================
// //   // LOADING
// //   // =========================================================

// //   const [saving, setSaving] = useState(false);
// //   const [loadingCourses, setLoadingCourses] = useState(false);
// //   const [loadingMyCourses, setLoadingMyCourses] = useState(false);

// //   useEffect(() => {
// //     fetchMyCourses();
// //   }, []);

// //   // =========================================================
// //   // HELPERS
// //   // =========================================================

// //   const getCourseId = (course) => {
// //     return (
// //       course?.course_id ??
// //       course?.courseId ??
// //       course?.id
// //     );
// //   };

// //   const getCourseName = (course) => {
// //     return (
// //       course?.course_name ||
// //       course?.courseTitle ||
// //       course?.course_title ||
// //       "Course"
// //     );
// //   };

// //   const getResponseData = async (response) => {
// //     const text = await response.text();

// //     if (!text) return {};

// //     try {
// //       return JSON.parse(text);
// //     } catch {
// //       return { message: text };
// //     }
// //   };

// //   const getValue = (value, fallback = "Not available") => {
// //     if (value === null || value === undefined || value === "") {
// //       return fallback;
// //     }

// //     return String(value);
// //   };

// //   const getGradeColor = (g) => {
// //     switch (String(g || "").toUpperCase()) {
// //       case "A":
// //         return "#10B981";
// //       case "B":
// //         return "#3B82F6";
// //       case "C":
// //         return "#F59E0B";
// //       case "D":
// //         return "#EF4444";
// //       case "F":
// //         return "#DC2626";
// //       default:
// //         return "#64748B";
// //     }
// //   };

// //   const getVerificationColor = (status) => {
// //     switch (String(status || "").toLowerCase()) {
// //       case "verified":
// //       case "approved":
// //         return "#10B981";

// //       case "rejected":
// //       case "failed":
// //         return "#EF4444";

// //       case "pending":
// //         return "#F59E0B";

// //       default:
// //         return "#64748B";
// //     }
// //   };

// //   const formatDate = (dateValue) => {
// //     if (!dateValue) return "Not available";

// //     const date = new Date(dateValue);

// //     if (Number.isNaN(date.getTime())) {
// //       return String(dateValue);
// //     }

// //     return date.toLocaleDateString();
// //   };

// //   // =========================================================
// //   // RESET FORM
// //   // =========================================================

// //   const resetForm = () => {
// //     setSelectedCourse(null);

// //     setGrade("");
// //     setInstitute("");
// //     setHourlyRate("");

// //     setPreviousTeacher("");
// //     setPreviousTeacherInstitute("");
// //     setStudyYear("");

// //     setCourseIsProgramming(false);
// //     setCourseHasLab(false);
// //     setProgrammingLanguage("");
// //     setLabCompleted(false);
// //     setLabAnswered(false);
// //     setTranscriptFile(null);

// //     setMinRate(null);
// //     setMaxRate(null);

// //     setLoadingRateRange(false);
// //     setRateRangeError("");
// //   };

// //   // =========================================================
// //   // GET MY COURSES
// //   // =========================================================

// //   const fetchMyCourses = async () => {
// //     try {
// //       setLoadingMyCourses(true);

// //       const token = await AsyncStorage.getItem("token");

// //       if (!token) {
// //         Alert.alert(
// //           "Session Expired",
// //           "Please login again."
// //         );
// //         return;
// //       }

// //       const res = await fetch(
// //         `${BASE_URL}/Tutor/my-courses`,
// //         {
// //           method: "GET",
// //           headers: {
// //             Authorization: `Bearer ${token}`,
// //             Accept: "application/json",
// //           },
// //         }
// //       );

// //       const data = await getResponseData(res);

// //       console.log("My Courses API Response:", data);

// //       if (res.ok) {
// //         const courses = Array.isArray(data.courses)
// //           ? data.courses
// //           : [];

// //         setMyCourses(courses);

// //         setTotalCourses(
// //           data.total_courses ?? courses.length
// //         );
// //       } else {
// //         console.log("My Courses Error:", data);

// //         Alert.alert(
// //           "Error",
// //           data.message || "Unable to load your courses."
// //         );
// //       }
// //     } catch (error) {
// //       console.log("Fetch My Courses Error:", error);

// //       Alert.alert(
// //         "Connection Error",
// //         "Unable to load your courses. Please try again."
// //       );
// //     } finally {
// //       setLoadingMyCourses(false);
// //     }
// //   };

// //   // =========================================================
// //   // GET ALL AVAILABLE COURSES
// //   // =========================================================

// //   const fetchAllCourses = async () => {
// //     try {
// //       setLoadingCourses(true);

// //       const token = await AsyncStorage.getItem("token");

// //       if (!token) {
// //         Alert.alert(
// //           "Session Expired",
// //           "Please login again."
// //         );
// //         return;
// //       }

// //       const res = await fetch(
// //         `${BASE_URL}/Tutor/all-courses`,
// //         {
// //           method: "GET",
// //           headers: {
// //             Authorization: `Bearer ${token}`,
// //             Accept: "application/json",
// //           },
// //         }
// //       );

// //       const data = await getResponseData(res);

// //       if (res.ok) {
// //         setAvailableCourses(
// //           Array.isArray(data)
// //             ? data
// //             : Array.isArray(data.courses)
// //             ? data.courses
// //             : []
// //         );

// //         setShowCourses(true);
// //       } else {
// //         console.log("All Courses Error:", data);

// //         Alert.alert(
// //           "Error",
// //           data.message || "Unable to load available courses."
// //         );
// //       }
// //     } catch (error) {
// //       console.log("Fetch All Courses Error:", error);

// //       Alert.alert(
// //         "Error",
// //         "Unable to connect to the server."
// //       );
// //     } finally {
// //       setLoadingCourses(false);
// //     }
// //   };

// //   // =========================================================
// //   // GET COURSE MINIMUM AND MAXIMUM HOURLY RATE
// //   // NEW BACKEND API
// //   // GET: /Tutor/course-rate-range/{courseId}
// //   // =========================================================

// //   const fetchCourseRateRange = async (courseId) => {
// //     try {
// //       setLoadingRateRange(true);
// //       setRateRangeError("");

// //       setMinRate(null);
// //       setMaxRate(null);

// //       const token = await AsyncStorage.getItem("token");

// //       if (!token) {
// //         setRateRangeError(
// //           "Your session has expired. Please login again."
// //         );

// //         Alert.alert(
// //           "Session Expired",
// //           "Please login again."
// //         );

// //         return false;
// //       }

// //       const res = await fetch(
// //         `${BASE_URL}/Tutor/course-rate-range/${courseId}`,
// //         {
// //           method: "GET",
// //           headers: {
// //             Authorization: `Bearer ${token}`,
// //             Accept: "application/json",
// //           },
// //         }
// //       );

// //       const data = await getResponseData(res);

// //       console.log(
// //         "Course Rate Range API Response:",
// //         data
// //       );

// //       if (!res.ok) {
// //         setRateRangeError(
// //           data.message ||
// //             "Unable to fetch the hourly rate range."
// //         );

// //         return false;
// //       }

// //       // BACKEND RESPONSE:
// //       //
// //       // {
// //       //   message: "Course rate range fetched successfully.",
// //       //   course_id: 1,
// //       //   course_title: "Programming Fundamentals",
// //       //   min_hourly_rate: 500,
// //       //   max_hourly_rate: 2500
// //       // }

// //       const minimum = Number(data.min_hourly_rate);
// //       const maximum = Number(data.max_hourly_rate);

// //       // VALIDATE API RESPONSE

// //       if (
// //         data.min_hourly_rate === null ||
// //         data.min_hourly_rate === undefined ||
// //         data.max_hourly_rate === null ||
// //         data.max_hourly_rate === undefined ||
// //         !Number.isFinite(minimum) ||
// //         !Number.isFinite(maximum) ||
// //         minimum < 0 ||
// //         maximum < minimum
// //       ) {
// //         setRateRangeError(
// //           "The administrator has not configured a valid rate range for this course."
// //         );

// //         return false;
// //       }

// //       // SAVE ADMIN RATE RANGE

// //       setMinRate(minimum);
// //       setMaxRate(maximum);

// //       // COURSE TYPE (drives required fields):
// //       // is_programming  -> Programming Language required
// //       // has_lab_component -> Lab answer required

// //       setCourseIsProgramming(
// //         data.is_programming === true ||
// //           data.isProgramming === true
// //       );

// //       setCourseHasLab(
// //         data.has_lab_component === true ||
// //           data.hasLabComponent === true
// //       );

// //       console.log("Minimum Hourly Rate:", minimum);
// //       console.log("Maximum Hourly Rate:", maximum);

// //       return true;

// //     } catch (error) {
// //       console.log(
// //         "Fetch Course Rate Range Error:",
// //         error
// //       );

// //       setRateRangeError(
// //         "Unable to connect to the server while fetching the course rate range."
// //       );

// //       return false;

// //     } finally {
// //       setLoadingRateRange(false);
// //     }
// //   };

// //   // =========================================================
// //   // OPEN COURSE DETAILS MODAL
// //   // FETCH RATE RANGE WHEN COURSE IS SELECTED
// //   // =========================================================

// //   const openGradeDialog = async (course) => {
// //     resetForm();

// //     setSelectedCourse(course);

// //     setGradeModalVisible(true);

// //     const courseId = Number(getCourseId(course));

// //     if (!Number.isInteger(courseId) || courseId <= 0) {
// //       setRateRangeError(
// //         "Invalid course ID. Please select the course again."
// //       );

// //       return;
// //     }

// //     // FETCH ADMIN MINIMUM / MAXIMUM RATE

// //     await fetchCourseRateRange(courseId);
// //   };

// //   // =========================================================
// //   // CHECKBOXES
// //   // =========================================================

// //   const toggleLabCompleted = () => {
// //     setLabCompleted((previous) => !previous);
// //     setLabAnswered(true);
// //   };

// //   const renderCheckbox = (checked, onPress, label) => (
// //     <TouchableOpacity
// //       style={styles.checkboxRow}
// //       activeOpacity={0.7}
// //       onPress={onPress}
// //     >
// //       <Icon
// //         name={
// //           checked
// //             ? "check-box"
// //             : "check-box-outline-blank"
// //         }
// //         size={25}
// //         color={checked ? PRIMARY : "#94A3B8"}
// //       />

// //       <Text style={styles.checkboxText}>
// //         {label}
// //       </Text>
// //     </TouchableOpacity>
// //   );

// //   // =========================================================
// //   // TRANSCRIPT PICKER
// //   // Accepts: .pdf, .jpg, .jpeg, .png (as required by backend)
// //   // =========================================================

// //   const getMimeTypeFromFileName = (fileName) => {
// //     const extension = (fileName || "")
// //       .split(".")
// //       .pop()
// //       ?.toLowerCase();

// //     switch (extension) {
// //       case "pdf":
// //         return "application/pdf";
// //       case "jpg":
// //       case "jpeg":
// //         return "image/jpeg";
// //       case "png":
// //         return "image/png";
// //       default:
// //         return "application/octet-stream";
// //     }
// //   };

// //   const pickTranscript = async () => {
// //     try {
// //       setPickingTranscript(true);

// //       const results = await pick({
// //         type: [types.pdf, types.images],
// //         allowMultiSelection: false,
// //         allowVirtualFiles: false,
// //       });

// //       if (!results || results.length === 0) return;

// //       const file = results[0];

// //       if (!file.uri) {
// //         Alert.alert(
// //           "File Error",
// //           "Selected file does not have a valid URI."
// //         );
// //         return;
// //       }

// //       const fileName =
// //         file.name || `transcript_${Date.now()}.pdf`;

// //       // VALIDATE EXTENSION (.pdf, .jpg, .jpeg, .png)

// //       const extension = (fileName.split(".").pop() || "")
// //         .toLowerCase();

// //       if (
// //         !["pdf", "jpg", "jpeg", "png"].includes(extension)
// //       ) {
// //         Alert.alert(
// //           "Invalid File Type",
// //           "Transcript must be a PDF, JPG, JPEG or PNG file."
// //         );
// //         return;
// //       }

// //       const copyResults = await keepLocalCopy({
// //         files: [
// //           {
// //             uri: file.uri,
// //             fileName,
// //           },
// //         ],
// //         destination: "cachesDirectory",
// //       });

// //       const copyResult = copyResults?.[0];

// //       if (!copyResult || copyResult.status !== "success") {
// //         Alert.alert(
// //           "File Error",
// //           copyResult?.copyError ||
// //             "Unable to prepare selected file."
// //         );
// //         return;
// //       }

// //       const localUri = copyResult.localUri;

// //       if (!localUri) {
// //         Alert.alert(
// //           "File Error",
// //           "Local file URI is missing."
// //         );
// //         return;
// //       }

// //       setTranscriptFile({
// //         uri: localUri,
// //         name: fileName,
// //         type:
// //           file.type || getMimeTypeFromFileName(fileName),
// //         size: file.size || 0,
// //       });
// //     } catch (error) {
// //       if (
// //         isErrorWithCode(error) &&
// //         error.code === errorCodes.OPERATION_CANCELED
// //       ) {
// //         return;
// //       }

// //       console.log("TRANSCRIPT PICKER ERROR:", error);

// //       Alert.alert(
// //         "File Error",
// //         error?.message || "Unable to select transcript file."
// //       );
// //     } finally {
// //       setPickingTranscript(false);
// //     }
// //   };

// //   // =========================================================
// //   // ADD COURSE
// //   // =========================================================

// //   const addCourse = async () => {
// //     if (saving) return;

// //     if (!selectedCourse) {
// //       Alert.alert(
// //         "Error",
// //         "Please select a course."
// //       );

// //       return;
// //     }

// //     // COURSE ID

// //     const courseId = Number(getCourseId(selectedCourse));

// //     if (!Number.isInteger(courseId) || courseId <= 0) {
// //       Alert.alert(
// //         "Invalid Course",
// //         "Please select a valid course."
// //       );

// //       return;
// //     }

// //     // GRADE

// //     const enteredGrade = grade.trim().toUpperCase();

// //     if (!["A", "B", "C", "D", "F"].includes(enteredGrade)) {
// //       Alert.alert(
// //         "Invalid Grade",
// //         "Please enter A, B, C, D or F."
// //       );

// //       return;
// //     }

// //     // INSTITUTE

// //     const enteredInstitute = institute.trim();

// //     if (!enteredInstitute) {
// //       Alert.alert(
// //         "Institute Required",
// //         "Please enter your institute."
// //       );

// //       return;
// //     }

// //     if (enteredInstitute.length > 150) {
// //       Alert.alert(
// //         "Invalid Institute",
// //         "Institute name cannot exceed 150 characters."
// //       );

// //       return;
// //     }

// //     // =====================================================
// //     // ADMIN RATE RANGE MUST BE FETCHED BEFORE ADDING COURSE
// //     // =====================================================

// //     if (loadingRateRange) {
// //       Alert.alert(
// //         "Please Wait",
// //         "Course hourly rate range is still loading."
// //       );

// //       return;
// //     }

// //     if (
// //       rateRangeError ||
// //       minRate === null ||
// //       maxRate === null ||
// //       !Number.isFinite(minRate) ||
// //       !Number.isFinite(maxRate)
// //     ) {
// //       Alert.alert(
// //         "Rate Range Not Available",
// //         "Please load the course's minimum and maximum hourly rate before saving."
// //       );

// //       return;
// //     }

// //     // =====================================================
// //     // HOURLY RATE
// //     // =====================================================

// //     const rate = Number(hourlyRate);

// //     if (!Number.isFinite(rate) || rate <= 0) {
// //       Alert.alert(
// //         "Invalid Hourly Rate",
// //         "Please enter a valid hourly rate."
// //       );

// //       return;
// //     }

// //     // =====================================================
// //     // CHECK ADMIN MINIMUM / MAXIMUM RATE
// //     // =====================================================

// //     if (rate < minRate || rate > maxRate) {
// //       Alert.alert(
// //         "Invalid Hourly Rate",
// //         `You can set hourly rate between Rs. ${minRate} and Rs. ${maxRate}.`
// //       );

// //       return;
// //     }

// //     // PREVIOUS TEACHER

// //     const enteredPreviousTeacher = previousTeacher.trim();

// //     if (!enteredPreviousTeacher) {
// //       Alert.alert(
// //         "Previous Teacher Required",
// //         "Please enter the name of your previous teacher."
// //       );

// //       return;
// //     }

// //     if (enteredPreviousTeacher.length > 150) {
// //       Alert.alert(
// //         "Invalid Teacher Name",
// //         "Teacher name cannot exceed 150 characters."
// //       );

// //       return;
// //     }

// //     // STUDY YEAR

// //     let enteredStudyYear = null;

// //     if (studyYear.trim() !== "") {
// //       const year = Number(studyYear);

// //       if (
// //         !Number.isInteger(year) ||
// //         year < 1900 ||
// //         year > new Date().getFullYear()
// //       ) {
// //         Alert.alert(
// //           "Invalid Study Year",
// //           "Please enter a valid study year."
// //         );

// //         return;
// //       }

// //       enteredStudyYear = year;
// //     }

// //     // PREVIOUS TEACHER INSTITUTE
// //     // (required by the updated backend)

// //     const enteredPreviousTeacherInstitute =
// //       previousTeacherInstitute.trim();

// //     if (!enteredPreviousTeacherInstitute) {
// //       Alert.alert(
// //         "Previous Teacher Institute Required",
// //         "Please enter the institute of your previous teacher."
// //       );

// //       return;
// //     }

// //     if (enteredPreviousTeacherInstitute.length > 150) {
// //       Alert.alert(
// //         "Invalid Institute Name",
// //         "Institute name cannot exceed 150 characters."
// //       );

// //       return;
// //     }

// //     // TRANSCRIPT FILE
// //     // (required by the updated backend)

// //     if (!transcriptFile?.uri) {
// //       Alert.alert(
// //         "Transcript Required",
// //         "Please upload your transcript / grade sheet (PDF, JPG, JPEG or PNG)."
// //       );

// //       return;
// //     }

// //     // PROGRAMMING LANGUAGE
// //     // Required only when the course is a programming course.

// //     let enteredProgrammingLanguage = null;

// //     if (courseIsProgramming) {
// //       enteredProgrammingLanguage = programmingLanguage.trim();

// //       if (!enteredProgrammingLanguage) {
// //         Alert.alert(
// //           "Programming Language Required",
// //           "Please enter the programming language."
// //         );

// //         return;
// //       }

// //       if (enteredProgrammingLanguage.length > 100) {
// //         Alert.alert(
// //           "Invalid Programming Language",
// //           "Programming language cannot exceed 100 characters."
// //         );

// //         return;
// //       }
// //     }

// //     // LAB ANSWER
// //     // Required only when the course has a lab component.

// //     if (courseHasLab && !labAnswered) {
// //       Alert.alert(
// //         "Lab Answer Required",
// //         "Please indicate whether you have completed / attended the lab."
// //       );

// //       return;
// //     }

// //     const enteredLabCompleted =
// //       courseHasLab ? labCompleted : null;

// //     // =====================================================
// //     // API REQUEST
// //     // POST: /Tutor/add-courses
// //     //
// //     // Updated backend expects multipart/form-data:
// //     // AddTutorCoursesDto { Courses: [ TutorCourseItemDto ] }
// //     // TutorCourseItemDto:
// //     //   CourseId, Grade, Institute, PreviousTeacher,
// //     //   PreviousTeacherInstitute, StudyYear, HourlyRate,
// //     //   ProgrammingLanguage, LabCompleted, TranscriptFile
// //     // =====================================================

// //     try {
// //       setSaving(true);

// //       const token = await AsyncStorage.getItem("token");

// //       if (!token) {
// //         Alert.alert(
// //           "Session Expired",
// //           "Please login again."
// //         );

// //         return;
// //       }

// //       // FORM PARTS (index 0 = first course)

// //       const formParts = [
// //         {
// //           name: "Courses[0].CourseId",
// //           data: String(courseId),
// //         },
// //         {
// //           name: "Courses[0].Grade",
// //           data: enteredGrade,
// //         },
// //         {
// //           name: "Courses[0].Institute",
// //           data: enteredInstitute,
// //         },
// //         {
// //           name: "Courses[0].PreviousTeacher",
// //           data: enteredPreviousTeacher,
// //         },
// //         {
// //           name: "Courses[0].PreviousTeacherInstitute",
// //           data: enteredPreviousTeacherInstitute,
// //         },
// //         {
// //           name: "Courses[0].HourlyRate",
// //           data: String(rate),
// //         },
// //       ];

// //       if (enteredStudyYear !== null) {
// //         formParts.push({
// //           name: "Courses[0].StudyYear",
// //           data: String(enteredStudyYear),
// //         });
// //       }

// //       if (enteredProgrammingLanguage) {
// //         formParts.push({
// //           name: "Courses[0].ProgrammingLanguage",
// //           data: enteredProgrammingLanguage,
// //         });
// //       }

// //       if (enteredLabCompleted !== null) {
// //         formParts.push({
// //           name: "Courses[0].LabCompleted",
// //           data: enteredLabCompleted ? "true" : "false",
// //         });
// //       }

// //       // REQUIRED TRANSCRIPT FILE

// //       const transcriptPath = transcriptFile.uri.startsWith(
// //         "file://"
// //       )
// //         ? transcriptFile.uri.replace("file://", "")
// //         : transcriptFile.uri;

// //       formParts.push({
// //         name: "Courses[0].TranscriptFile",
// //         filename: transcriptFile.name || "transcript.pdf",
// //         type: transcriptFile.type || "application/pdf",
// //         data: ReactNativeBlobUtil.wrap(transcriptPath),
// //       });

// //       console.log(
// //         "Add Course Request (multipart):",
// //         "courseId:",
// //         courseId,
// //         "grade:",
// //         enteredGrade,
// //         "rate:",
// //         rate
// //       );

// //       const res = await ReactNativeBlobUtil.fetch(
// //         "POST",
// //         `${BASE_URL}/Tutor/add-courses`,
// //         {
// //           Authorization: `Bearer ${token}`,
// //           Accept: "application/json",
// //           "Content-Type": "multipart/form-data",
// //         },
// //         formParts
// //       );

// //       const status = res.info().status;

// //       let data = {};

// //       try {
// //         data = res.data ? JSON.parse(res.data) : {};
// //       } catch (parseError) {
// //         console.log("ADD COURSE PARSE ERROR:", parseError);
// //       }

// //       console.log(
// //         "Add Course Response:",
// //         status,
// //         data
// //       );

// //       const ok = status >= 200 && status < 300;

// //       if (ok) {
// //         const courseName = getCourseName(selectedCourse);

// //         setGradeModalVisible(false);
// //         setShowCourses(false);

// //         resetForm();

// //         await fetchMyCourses();

// //         Alert.alert(
// //           "Success",
// //           `${courseName} added successfully.` +
// //             (data.verification_status
// //               ? `\n\nVerification Status: ${data.verification_status}\n` +
// //                 `Your transcript will be reviewed by the admin.`
// //               : "")
// //         );
// //       } else {
// //         if (
// //           data?.min_rate !== undefined &&
// //           data?.max_rate !== undefined
// //         ) {
// //           Alert.alert(
// //             "Invalid Hourly Rate",
// //             data.message ||
// //               `Allowed rate: Rs. ${data.min_rate} - Rs. ${data.max_rate} / hour.`
// //           );
// //         } else {
// //           Alert.alert(
// //             "Error",
// //             data.message ||
// //               (typeof res.data === "string" && res.data) ||
// //               "Unable to add course."
// //           );
// //         }
// //       }

// //     } catch (error) {
// //       console.log(
// //         "Add Course Error:",
// //         error
// //       );

// //       Alert.alert(
// //         "Error",
// //         "Something went wrong while adding the course."
// //       );

// //     } finally {
// //       setSaving(false);
// //     }
// //   };

// //   // =========================================================
// //   // RENDER COURSE INFORMATION ROW
// //   // =========================================================

// //   const renderDetailRow = (
// //     icon,
// //     label,
// //     value,
// //     valueColor = "#64748B"
// //   ) => (
// //     <View style={styles.informationRow}>
// //       <Icon
// //         name={icon}
// //         size={15}
// //         color="#64748B"
// //       />

// //       <Text style={styles.informationLabel}>
// //         {label}:
// //       </Text>

// //       <Text
// //         style={[
// //           styles.informationValue,
// //           { color: valueColor },
// //         ]}
// //       >
// //         {getValue(value)}
// //       </Text>
// //     </View>
// //   );

// //   // =========================================================
// //   // RENDER MY COURSE CARD
// //   // =========================================================

// //   const renderMyCourseCard = (course, index) => {
// //     const programming =
// //       course.is_programming_subject ??
// //       course.isProgrammingSubject ??
// //       false;

// //     const verificationStatus =
// //       course.grade_verification_status ??
// //       course.gradeVerificationStatus ??
// //       "Pending";

// //     const language =
// //       course.programming_language ??
// //       course.programmingLanguage;

// //     const labValue =
// //       course.lab_completed ??
// //       course.labCompleted;

// //     return (
// //       <View
// //         key={course.course_id ?? course.courseId ?? index}
// //         style={styles.courseCard}
// //       >
// //         {/* COURSE HEADER */}

// //         <View style={styles.cardHeader}>
// //           <View style={styles.courseIconBox}>
// //             <Icon
// //               name="menu-book"
// //               size={21}
// //               color={PRIMARY}
// //             />
// //           </View>

// //           <View style={styles.courseInfo}>
// //             <Text
// //               style={styles.courseName}
// //               numberOfLines={2}
// //             >
// //               {getCourseName(course)}
// //             </Text>

// //             <Text style={styles.courseIdText}>
// //               Course ID: {course.course_id ?? course.courseId}
// //             </Text>
// //           </View>

// //           <View
// //             style={[
// //               styles.gradeBadge,
// //               {
// //                 backgroundColor:
// //                   `${getGradeColor(course.grade)}15`,
// //               },
// //             ]}
// //           >
// //             <Text
// //               style={[
// //                 styles.gradeText,
// //                 { color: getGradeColor(course.grade) },
// //               ]}
// //             >
// //               Grade {getValue(course.grade, "-")}
// //             </Text>
// //           </View>
// //         </View>

// //         <View style={styles.cardDivider} />

// //         {/* BASIC COURSE INFORMATION */}

// //         <Text style={styles.cardSectionTitle}>
// //           Course Information
// //         </Text>

// //         {renderDetailRow(
// //           "account-balance",
// //           "Institute",
// //           course.institute
// //         )}

// //         {renderDetailRow(
// //           "payments",
// //           "Hourly Rate",
// //           `Rs. ${course.hourly_rate ?? course.hourlyRate ?? 0} / hour`,
// //           "#10B981"
// //         )}

// //         {/* PREVIOUS TEACHER */}

// //         <View style={styles.cardDivider} />

// //         <Text style={styles.cardSectionTitle}>
// //           Previous Teacher Information
// //         </Text>

// //         {renderDetailRow(
// //           "person",
// //           "Teacher",
// //           course.previous_teacher ??
// //             course.previousTeacher
// //         )}

// //         {renderDetailRow(
// //           "account-balance",
// //           "Teacher Institute",
// //           course.previous_teacher_institute ??
// //             course.previousTeacherInstitute
// //         )}

// //         {renderDetailRow(
// //           "calendar-today",
// //           "Study Year",
// //           course.study_year ??
// //             course.studyYear
// //         )}

// //         {renderDetailRow(
// //           "description",
// //           "Description",
// //           course.previous_teacher_description ??
// //             course.previousTeacherDescription
// //         )}

// //         {/* PROGRAMMING INFORMATION */}

// //         <View style={styles.cardDivider} />

// //         <Text style={styles.cardSectionTitle}>
// //           Programming Information
// //         </Text>

// //         {renderDetailRow(
// //           "code",
// //           "Programming Subject",
// //           programming ? "Yes" : "No",
// //           programming ? "#10B981" : "#64748B"
// //         )}

// //         {programming && (
// //           <>
// //             {renderDetailRow(
// //               "code",
// //               "Programming Language",
// //               language
// //             )}

// //             {renderDetailRow(
// //               "science",
// //               "Lab Completed",
// //               labValue === true
// //                 ? "Yes"
// //                 : labValue === false
// //                 ? "No"
// //                 : "Not available",
// //               labValue === true ? "#10B981" : "#F59E0B"
// //             )}
// //           </>
// //         )}

// //         {/* GRADE VERIFICATION */}

// //         <View style={styles.cardDivider} />

// //         <Text style={styles.cardSectionTitle}>
// //           Grade Verification
// //         </Text>

// //         <View style={styles.verificationRow}>
// //           <Icon
// //             name="verified-user"
// //             size={16}
// //             color={getVerificationColor(verificationStatus)}
// //           />

// //           <Text style={styles.informationLabel}>
// //             Status:
// //           </Text>

// //           <View
// //             style={[
// //               styles.verificationBadge,
// //               {
// //                 backgroundColor:
// //                   `${getVerificationColor(verificationStatus)}15`,
// //               },
// //             ]}
// //           >
// //             <Text
// //               style={[
// //                 styles.verificationText,
// //                 {
// //                   color: getVerificationColor(
// //                     verificationStatus
// //                   ),
// //                 },
// //               ]}
// //             >
// //               {verificationStatus}
// //             </Text>
// //           </View>
// //         </View>

// //         {renderDetailRow(
// //           "person",
// //           "Verified By",
// //           course.verified_by ?? course.verifiedBy
// //         )}

// //         {renderDetailRow(
// //           "event",
// //           "Verified Date",
// //           formatDate(
// //             course.verified_date ?? course.verifiedDate
// //           )
// //         )}

// //         {renderDetailRow(
// //           "comment",
// //           "Remarks",
// //           course.verification_remarks ??
// //             course.verificationRemarks
// //         )}
// //       </View>
// //     );
// //   };

// //   // =========================================================
// //   // MAIN UI
// //   // =========================================================

// //   return (
// //     <SafeAreaView style={styles.container}>
// //       <StatusBar
// //         backgroundColor="#FFFFFF"
// //         barStyle="dark-content"
// //       />

// //       {/* HEADER */}

// //       <View style={styles.header}>
// //         <TouchableOpacity
// //           style={styles.iconBtn}
// //           activeOpacity={0.7}
// //           onPress={() => navigation.navigate("TutorDrawer")}
// //         >
// //           <Icon
// //             name="menu"
// //             size={22}
// //             color={PRIMARY}
// //           />
// //         </TouchableOpacity>

// //         <View style={styles.headerCenter}>
// //           <Image
// //             source={require("../../../assets/images/logo.png")}
// //             style={styles.logoImage}
// //             resizeMode="contain"
// //           />

// //           <Text style={styles.logoText}>
// //             House of Tutor
// //           </Text>
// //         </View>

// //         <View style={{ width: 40 }} />
// //       </View>

// //       {/* MAIN CONTENT */}

// //       <View style={styles.content}>
// //         {!showCourses ? (
// //           <>
// //             {/* MY COURSES HEADER */}

// //             <View style={styles.sectionHeader}>
// //               <View>
// //                 <Text style={styles.sectionTitle}>
// //                   My Courses
// //                 </Text>

// //                 <Text style={styles.sectionSubtitle}>
// //                   Subjects you are currently offering
// //                 </Text>
// //               </View>

// //               <View style={styles.countBadge}>
// //                 <Text style={styles.countBadgeText}>
// //                   {totalCourses}
// //                 </Text>
// //               </View>
// //             </View>

// //             {/* MY COURSES LIST */}

// //             <ScrollView
// //               showsVerticalScrollIndicator={false}
// //               contentContainerStyle={styles.scrollList}
// //             >
// //               {loadingMyCourses ? (
// //                 <View style={styles.loadingContainer}>
// //                   <ActivityIndicator
// //                     size="large"
// //                     color={PRIMARY}
// //                   />

// //                   <Text style={styles.loadingText}>
// //                     Loading your courses...
// //                   </Text>
// //                 </View>
// //               ) : myCourses.length > 0 ? (
// //                 myCourses.map((course, index) =>
// //                   renderMyCourseCard(course, index)
// //                 )
// //               ) : (
// //                 <View style={styles.emptyContainer}>
// //                   <View style={styles.emptyIconCircle}>
// //                     <Icon
// //                       name="auto-stories"
// //                       size={40}
// //                       color="#94A3B8"
// //                     />
// //                   </View>

// //                   <Text style={styles.emptyTitle}>
// //                     No Courses Added Yet
// //                   </Text>

// //                   <Text style={styles.emptySubtext}>
// //                     Tap the floating button below to explore
// //                     available subjects and add them to your
// //                     tutor profile.
// //                   </Text>
// //                 </View>
// //               )}
// //             </ScrollView>

// //             {/* FLOATING ADD BUTTON */}

// //             <TouchableOpacity
// //               style={styles.floatingBtn}
// //               activeOpacity={0.85}
// //               onPress={fetchAllCourses}
// //               disabled={loadingCourses}
// //             >
// //               {loadingCourses ? (
// //                 <ActivityIndicator color="#FFFFFF" />
// //               ) : (
// //                 <Icon
// //                   name="add"
// //                   size={28}
// //                   color="#FFFFFF"
// //                 />
// //               )}
// //             </TouchableOpacity>
// //           </>
// //         ) : (
// //           <>
// //             {/* AVAILABLE COURSES HEADER */}

// //             <View style={styles.sectionHeader}>
// //               <View>
// //                 <Text style={styles.sectionTitle}>
// //                   Available Courses
// //                 </Text>

// //                 <Text style={styles.sectionSubtitle}>
// //                   Select a subject to enter your details
// //                 </Text>
// //               </View>

// //               <TouchableOpacity
// //                 style={styles.closeBtn}
// //                 activeOpacity={0.7}
// //                 onPress={() => setShowCourses(false)}
// //               >
// //                 <Icon
// //                   name="close"
// //                   size={20}
// //                   color="#64748B"
// //                 />
// //               </TouchableOpacity>
// //             </View>

// //             {/* AVAILABLE COURSES */}

// //             <ScrollView
// //               showsVerticalScrollIndicator={false}
// //               contentContainerStyle={styles.scrollList}
// //             >
// //               {availableCourses.length > 0 ? (
// //                 availableCourses.map((course, index) => (
// //                   <TouchableOpacity
// //                     key={getCourseId(course) ?? index}
// //                     style={styles.availableCard}
// //                     activeOpacity={0.7}
// //                     onPress={() => openGradeDialog(course)}
// //                   >
// //                     <View style={styles.availableLeft}>
// //                       <View style={styles.availableIconBox}>
// //                         <Icon
// //                           name="add-task"
// //                           size={20}
// //                           color={PRIMARY}
// //                         />
// //                       </View>

// //                       <View style={{ flex: 1 }}>
// //                         <Text
// //                           style={styles.availableName}
// //                           numberOfLines={2}
// //                         >
// //                           {getCourseName(course)}
// //                         </Text>

// //                         {(course.adminSetMinHourlyRate != null ||
// //                           course.admin_set_min_hourly_rate != null) && (
// //                           <Text style={styles.availableRate}>
// //                             Rs.{" "}
// //                             {course.adminSetMinHourlyRate ??
// //                               course.admin_set_min_hourly_rate}
// //                             {" - "}
// //                             {course.adminSetMaxHourlyRate ??
// //                               course.admin_set_max_hourly_rate}
// //                             {" / hour"}
// //                           </Text>
// //                         )}
// //                       </View>
// //                     </View>

// //                     <Icon
// //                       name="chevron-right"
// //                       size={22}
// //                       color="#94A3B8"
// //                     />
// //                   </TouchableOpacity>
// //                 ))
// //               ) : (
// //                 <View style={styles.emptyContainer}>
// //                   <View style={styles.emptyIconCircle}>
// //                     <Icon
// //                       name="check-circle-outline"
// //                       size={40}
// //                       color="#10B981"
// //                     />
// //                   </View>

// //                   <Text style={styles.emptyTitle}>
// //                     All Caught Up
// //                   </Text>

// //                   <Text style={styles.emptySubtext}>
// //                     No additional courses are currently available.
// //                   </Text>
// //                 </View>
// //               )}
// //             </ScrollView>
// //           </>
// //         )}
// //       </View>

// //       {/* =====================================================
// //           ADD COURSE MODAL
// //       ====================================================== */}

// //       <Modal
// //         visible={gradeModalVisible}
// //         transparent
// //         animationType="fade"
// //         onRequestClose={() => {
// //           if (!saving) {
// //             setGradeModalVisible(false);
// //           }
// //         }}
// //       >
// //         <View style={styles.modalOverlay}>
// //           <View style={styles.modalCard}>
// //             <ScrollView
// //               showsVerticalScrollIndicator={false}
// //               keyboardShouldPersistTaps="handled"
// //             >
// //               <View style={styles.modalHeader}>
// //                 <Text style={styles.modalTitle}>
// //                   Add Subject Details
// //                 </Text>

// //                 <Text
// //                   style={styles.modalCourseName}
// //                   numberOfLines={2}
// //                 >
// //                   {selectedCourse
// //                     ? getCourseName(selectedCourse)
// //                     : ""}
// //                 </Text>
// //               </View>

// //               {/* GRADE */}

// //               <View style={styles.inputGroup}>
// //                 <Text style={styles.inputLabel}>
// //                   Grade Achieved *
// //                 </Text>

// //                 <View style={styles.inputWrapper}>
// //                   <Icon
// //                     name="workspace-premium"
// //                     size={20}
// //                     color="#64748B"
// //                     style={styles.inputIcon}
// //                   />

// //                   <TextInput
// //                     style={styles.textInput}
// //                     placeholder="e.g. A, B, C, D, F"
// //                     placeholderTextColor="#94A3B8"
// //                     value={grade}
// //                     maxLength={1}
// //                     autoCapitalize="characters"
// //                     onChangeText={setGrade}
// //                   />
// //                 </View>
// //               </View>

// //               {/* INSTITUTE */}

// //               <View style={styles.inputGroup}>
// //                 <Text style={styles.inputLabel}>
// //                   Institute *
// //                 </Text>

// //                 <View style={styles.inputWrapper}>
// //                   <Icon
// //                     name="account-balance"
// //                     size={20}
// //                     color="#64748B"
// //                     style={styles.inputIcon}
// //                   />

// //                   <TextInput
// //                     style={styles.textInput}
// //                     placeholder="e.g. BIIT University"
// //                     placeholderTextColor="#94A3B8"
// //                     value={institute}
// //                     maxLength={150}
// //                     onChangeText={setInstitute}
// //                     autoCapitalize="words"
// //                   />
// //                 </View>
// //               </View>

// //               {/* HOURLY RATE */}

// //               <View style={styles.inputGroup}>
// //                 <Text style={styles.inputLabel}>
// //                   Hourly Rate (PKR) *
// //                 </Text>

// //                 <View style={styles.inputWrapper}>
// //                   <Icon
// //                     name="payments"
// //                     size={20}
// //                     color="#64748B"
// //                     style={styles.inputIcon}
// //                   />

// //                   <TextInput
// //                     style={styles.textInput}
// //                     placeholder="e.g. 1500"
// //                     placeholderTextColor="#94A3B8"
// //                     keyboardType="decimal-pad"
// //                     value={hourlyRate}
// //                     onChangeText={setHourlyRate}
// //                   />
// //                 </View>

// //                 {/* RATE RANGE LOADING */}

// //                 {loadingRateRange ? (
// //                   <View style={styles.rateRangeBox}>
// //                     <ActivityIndicator
// //                       size="small"
// //                       color={PRIMARY}
// //                     />

// //                     <Text style={styles.rateRangeText}>
// //                       Fetching minimum and maximum hourly rate...
// //                     </Text>
// //                   </View>
// //                 ) : rateRangeError ? (
// //                   /* RATE RANGE ERROR */

// //                   <View style={styles.rateRangeErrorBox}>
// //                     <Icon
// //                       name="error-outline"
// //                       size={17}
// //                       color="#DC2626"
// //                     />

// //                     <View style={{ flex: 1 }}>
// //                       <Text style={styles.rateRangeErrorText}>
// //                         {rateRangeError}
// //                       </Text>

// //                       <TouchableOpacity
// //                         activeOpacity={0.7}
// //                         onPress={() => {
// //                           const courseId = Number(
// //                             getCourseId(selectedCourse)
// //                           );

// //                           if (
// //                             Number.isInteger(courseId) &&
// //                             courseId > 0
// //                           ) {
// //                             fetchCourseRateRange(courseId);
// //                           }
// //                         }}
// //                         style={styles.retryRateButton}
// //                       >
// //                         <Text style={styles.retryRateButtonText}>
// //                           Retry
// //                         </Text>
// //                       </TouchableOpacity>
// //                     </View>
// //                   </View>
// //                 ) : minRate !== null && maxRate !== null ? (
// //                   /* SUCCESSFULLY FETCHED RATE RANGE */

// //                   <View style={styles.rateRangeBox}>
// //                     <Icon
// //                       name="info-outline"
// //                       size={16}
// //                       color="#64748B"
// //                     />

// //                     <Text style={styles.rateRangeText}>
// //                       Allowed rate: Rs. {minRate.toLocaleString()} - Rs.{" "}
// //                       {maxRate.toLocaleString()} / hour
// //                     </Text>
// //                   </View>
// //                 ) : null}
// //               </View>

// //               {/* PREVIOUS TEACHER */}

// //               <View style={styles.inputGroup}>
// //                 <Text style={styles.inputLabel}>
// //                   Previous Teacher *
// //                 </Text>

// //                 <View style={styles.inputWrapper}>
// //                   <Icon
// //                     name="person"
// //                     size={20}
// //                     color="#64748B"
// //                     style={styles.inputIcon}
// //                   />

// //                   <TextInput
// //                     style={styles.textInput}
// //                     placeholder="e.g. Sir Munir"
// //                     placeholderTextColor="#94A3B8"
// //                     value={previousTeacher}
// //                     maxLength={150}
// //                     onChangeText={setPreviousTeacher}
// //                     autoCapitalize="words"
// //                   />
// //                 </View>
// //               </View>

// //               {/* PREVIOUS TEACHER INSTITUTE */}

// //               <View style={styles.inputGroup}>
// //                 <Text style={styles.inputLabel}>
// //                   Previous Teacher Institute *
// //                 </Text>

// //                 <View style={styles.inputWrapper}>
// //                   <Icon
// //                     name="account-balance"
// //                     size={20}
// //                     color="#64748B"
// //                     style={styles.inputIcon}
// //                   />

// //                   <TextInput
// //                     style={styles.textInput}
// //                     placeholder="e.g. NUST, FAST, Punjab College"
// //                     placeholderTextColor="#94A3B8"
// //                     value={previousTeacherInstitute}
// //                     maxLength={150}
// //                     onChangeText={
// //                       setPreviousTeacherInstitute
// //                     }
// //                     autoCapitalize="words"
// //                   />
// //                 </View>
// //               </View>

// //               {/* TRANSCRIPT / GRADE SHEET */}

// //               <View style={styles.inputGroup}>
// //                 <Text style={styles.inputLabel}>
// //                   Transcript / Grade Sheet *
// //                 </Text>

// //                 <Text style={styles.helperText}>
// //                   PDF, JPG, JPEG or PNG. Required by the
// //                   admin for grade verification.
// //                 </Text>

// //                 <TouchableOpacity
// //                   activeOpacity={0.7}
// //                   onPress={pickTranscript}
// //                   disabled={pickingTranscript}
// //                   style={[
// //                     styles.transcriptPickerBox,
// //                     transcriptFile &&
// //                       styles.transcriptPickerBoxSelected,
// //                   ]}
// //                 >
// //                   <Icon
// //                     name={
// //                       transcriptFile
// //                         ? "check-circle"
// //                         : "upload-file"
// //                     }
// //                     size={22}
// //                     color={
// //                       transcriptFile ? PRIMARY : "#64748B"
// //                     }
// //                   />

// //                   <Text
// //                     style={styles.transcriptPickerText}
// //                     numberOfLines={2}
// //                   >
// //                     {pickingTranscript
// //                       ? "Opening file picker..."
// //                       : transcriptFile
// //                       ? transcriptFile.name
// //                       : "Tap to upload transcript"}
// //                   </Text>

// //                   {transcriptFile ? (
// //                     <TouchableOpacity
// //                       onPress={() => setTranscriptFile(null)}
// //                       hitSlop={8}
// //                     >
// //                       <Icon
// //                         name="close"
// //                         size={20}
// //                         color="#DC2626"
// //                       />
// //                     </TouchableOpacity>
// //                   ) : null}
// //                 </TouchableOpacity>
// //               </View>

// //               {/* STUDY YEAR */}

// //               <View style={styles.inputGroup}>
// //                 <Text style={styles.inputLabel}>
// //                   Study Year (Optional)
// //                 </Text>

// //                 <View style={styles.inputWrapper}>
// //                   <Icon
// //                     name="calendar-today"
// //                     size={20}
// //                     color="#64748B"
// //                     style={styles.inputIcon}
// //                   />

// //                   <TextInput
// //                     style={styles.textInput}
// //                     placeholder="e.g. 2024"
// //                     placeholderTextColor="#94A3B8"
// //                     keyboardType="number-pad"
// //                     value={studyYear}
// //                     maxLength={4}
// //                     onChangeText={setStudyYear}
// //                   />
// //                 </View>
// //               </View>

// //               {/* COURSE TYPE
// //                   (set by the Admin on the course — shown for
// //                   information; the programming / lab questions
// //                   below are driven by these flags) */}

// //               <View style={styles.programmingBox}>
// //                 <Text style={styles.programmingHelper}>
// //                   {courseIsProgramming
// //                     ? "This is a programming course — the programming language is required."
// //                     : "This is a theory course."}
// //                   {courseHasLab
// //                     ? " It has a lab component — a lab answer is required."
// //                     : ""}
// //                 </Text>
// //               </View>

// //               {/* PROGRAMMING LANGUAGE
// //                   (required for programming courses) */}

// //               {courseIsProgramming && (
// //                 <View style={styles.programmingDetails}>
// //                   <View style={styles.inputGroup}>
// //                     <Text style={styles.inputLabel}>
// //                       Programming Language *
// //                     </Text>

// //                     <View style={styles.inputWrapper}>
// //                       <Icon
// //                         name="code"
// //                         size={20}
// //                         color="#64748B"
// //                         style={styles.inputIcon}
// //                       />

// //                       <TextInput
// //                         style={styles.textInput}
// //                         placeholder="e.g. Java, C++, Python"
// //                         placeholderTextColor="#94A3B8"
// //                         value={programmingLanguage}
// //                         maxLength={100}
// //                         onChangeText={
// //                           setProgrammingLanguage
// //                         }
// //                         autoCapitalize="words"
// //                       />
// //                     </View>

// //                     <Text style={styles.helperText}>
// //                       Enter the exact language name available in the system.
// //                     </Text>
// //                   </View>
// //                 </View>
// //               )}

// //               {/* LAB ANSWER
// //                   (required when the course has a lab component) */}

// //               {courseHasLab && (
// //                 <View style={styles.labBox}>
// //                   <Text style={styles.labTitle}>
// //                     Programming Lab *
// //                   </Text>

// //                   {renderCheckbox(
// //                     labCompleted,
// //                     toggleLabCompleted,
// //                     "I have completed / attended the lab"
// //                   )}

// //                   <Text style={styles.programmingHelper}>
// //                     Please indicate whether you have completed
// //                     or attended the practical lab.
// //                   </Text>
// //                 </View>
// //               )}

// //               {/* BUTTONS */}

// //               <View style={styles.modalButtons}>
// //                 <TouchableOpacity
// //                   style={[
// //                     styles.cancelBtn,
// //                     saving && styles.disabledButton,
// //                   ]}
// //                   activeOpacity={0.7}
// //                   disabled={saving}
// //                   onPress={() => setGradeModalVisible(false)}
// //                 >
// //                   <Text style={styles.cancelText}>
// //                     Cancel
// //                   </Text>
// //                 </TouchableOpacity>

// //                 <TouchableOpacity
// //                   style={[
// //                     styles.saveBtn,
// //                     (
// //                       saving ||
// //                       loadingRateRange ||
// //                       !!rateRangeError ||
// //                       minRate === null ||
// //                       maxRate === null
// //                     ) && styles.disabledButton,
// //                   ]}
// //                   activeOpacity={0.8}
// //                   disabled={
// //                     saving ||
// //                     loadingRateRange ||
// //                     !!rateRangeError ||
// //                     minRate === null ||
// //                     maxRate === null
// //                   }
// //                   onPress={addCourse}
// //                 >
// //                   {saving ? (
// //                     <ActivityIndicator color="#FFFFFF" />
// //                   ) : (
// //                     <Text style={styles.saveText}>
// //                       Save Course
// //                     </Text>
// //                   )}
// //                 </TouchableOpacity>
// //               </View>
// //             </ScrollView>
// //           </View>
// //         </View>
// //       </Modal>

// //       {/* BOTTOM NAVIGATION */}

// //       <View style={styles.bottomNav}>
// //         <TouchableOpacity
// //           style={styles.navItem}
// //           activeOpacity={0.7}
// //           onPress={() => navigation.navigate("TutorHome")}
// //         >
// //           <Icon
// //             name="calendar-month"
// //             size={22}
// //             color="#94A3B8"
// //           />

// //           <Text style={styles.inactiveTab}>
// //             Schedule
// //           </Text>
// //         </TouchableOpacity>

// //         <TouchableOpacity
// //           style={styles.navItem}
// //           activeOpacity={0.7}
// //           onPress={() =>
// //             navigation.navigate("TutorStudentRequest")
// //           }
// //         >
// //           <Icon
// //             name="description"
// //             size={22}
// //             color="#94A3B8"
// //           />

// //           <Text style={styles.inactiveTab}>
// //             Request
// //           </Text>
// //         </TouchableOpacity>

// //         <TouchableOpacity
// //           style={styles.navItem}
// //           activeOpacity={0.7}
// //           onPress={() =>
// //             navigation.navigate("TutorTodayClasses")
// //           }
// //         >
// //           <Icon
// //             name="school"
// //             size={22}
// //             color="#94A3B8"
// //           />

// //           <Text style={styles.inactiveTab}>
// //             Today
// //           </Text>
// //         </TouchableOpacity>

// //         <TouchableOpacity
// //           style={styles.navItem}
// //           activeOpacity={0.7}
// //         >
// //           <Icon
// //             name="add-box"
// //             size={22}
// //             color={PRIMARY}
// //           />

// //           <Text style={styles.activeTab}>
// //             Add
// //           </Text>
// //         </TouchableOpacity>
// //       </View>
// //     </SafeAreaView>
// //   );
// // };

// // export default TutorAddSubject;

// // // =============================================================
// // // STYLES
// // // =============================================================

// // const styles = StyleSheet.create({
// //   container: {
// //     flex: 1,
// //     backgroundColor: "#F8FAFC",
// //   },

// //   // HEADER

// //   header: {
// //     height: 60,
// //     backgroundColor: "#FFFFFF",
// //     flexDirection: "row",
// //     alignItems: "center",
// //     justifyContent: "space-between",
// //     paddingHorizontal: 16,
// //     borderBottomWidth: 1,
// //     borderBottomColor: "#F1F5F9",
// //     ...Platform.select({
// //       ios: {
// //         shadowColor: "#0F172A",
// //         shadowOffset: { width: 0, height: 2 },
// //         shadowOpacity: 0.04,
// //         shadowRadius: 8,
// //       },
// //       android: {
// //         elevation: 2,
// //       },
// //     }),
// //   },

// //   iconBtn: {
// //     width: 40,
// //     height: 40,
// //     borderRadius: 10,
// //     backgroundColor: "#F1F5F9",
// //     justifyContent: "center",
// //     alignItems: "center",
// //   },

// //   headerCenter: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //   },

// //   logoImage: {
// //     width: 26,
// //     height: 26,
// //     marginRight: 8,
// //   },

// //   logoText: {
// //     fontSize: 16,
// //     fontWeight: "700",
// //     color: PRIMARY,
// //     letterSpacing: -0.3,
// //   },

// //   // CONTENT

// //   content: {
// //     flex: 1,
// //     paddingHorizontal: 16,
// //     paddingTop: 16,
// //   },

// //   sectionHeader: {
// //     flexDirection: "row",
// //     justifyContent: "space-between",
// //     alignItems: "center",
// //     marginBottom: 16,
// //   },

// //   sectionTitle: {
// //     fontSize: 18,
// //     fontWeight: "700",
// //     color: "#0F172A",
// //     letterSpacing: -0.3,
// //   },

// //   sectionSubtitle: {
// //     fontSize: 12,
// //     color: "#64748B",
// //     marginTop: 2,
// //   },

// //   countBadge: {
// //     backgroundColor: "#EEF2FF",
// //     paddingHorizontal: 10,
// //     paddingVertical: 4,
// //     borderRadius: 12,
// //   },

// //   countBadgeText: {
// //     fontSize: 12,
// //     fontWeight: "700",
// //     color: PRIMARY,
// //   },

// //   closeBtn: {
// //     width: 36,
// //     height: 36,
// //     borderRadius: 18,
// //     backgroundColor: "#F1F5F9",
// //     justifyContent: "center",
// //     alignItems: "center",
// //   },

// //   scrollList: {
// //     paddingBottom: 100,
// //   },

// //   loadingContainer: {
// //     paddingVertical: 50,
// //     alignItems: "center",
// //   },

// //   loadingText: {
// //     color: "#64748B",
// //     marginTop: 10,
// //     fontSize: 13,
// //   },

// //   // COURSE CARD

// //   courseCard: {
// //     backgroundColor: "#FFFFFF",
// //     borderRadius: 16,
// //     padding: 16,
// //     marginBottom: 12,
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //     ...Platform.select({
// //       ios: {
// //         shadowColor: "#0F172A",
// //         shadowOffset: { width: 0, height: 2 },
// //         shadowOpacity: 0.03,
// //         shadowRadius: 8,
// //       },
// //       android: {
// //         elevation: 1,
// //       },
// //     }),
// //   },

// //   cardHeader: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //   },

// //   courseIconBox: {
// //     width: 42,
// //     height: 42,
// //     borderRadius: 12,
// //     backgroundColor: "#EEF2FF",
// //     justifyContent: "center",
// //     alignItems: "center",
// //     marginRight: 12,
// //   },

// //   courseInfo: {
// //     flex: 1,
// //   },

// //   courseName: {
// //     fontSize: 15,
// //     fontWeight: "700",
// //     color: "#0F172A",
// //     marginBottom: 4,
// //   },

// //   courseIdText: {
// //     fontSize: 11,
// //     color: "#94A3B8",
// //   },

// //   gradeBadge: {
// //     paddingHorizontal: 10,
// //     paddingVertical: 6,
// //     borderRadius: 8,
// //     marginLeft: 8,
// //   },

// //   gradeText: {
// //     fontSize: 12,
// //     fontWeight: "700",
// //   },

// //   cardDivider: {
// //     height: 1,
// //     backgroundColor: "#E2E8F0",
// //     marginVertical: 13,
// //   },

// //   cardSectionTitle: {
// //     fontSize: 12,
// //     fontWeight: "700",
// //     color: "#334155",
// //     marginBottom: 9,
// //     textTransform: "uppercase",
// //     letterSpacing: 0.4,
// //   },

// //   informationRow: {
// //     flexDirection: "row",
// //     alignItems: "flex-start",
// //     marginBottom: 8,
// //   },

// //   informationLabel: {
// //     fontSize: 12,
// //     fontWeight: "600",
// //     color: "#475569",
// //     marginLeft: 6,
// //     marginRight: 5,
// //   },

// //   informationValue: {
// //     flex: 1,
// //     fontSize: 12,
// //     color: "#64748B",
// //     lineHeight: 17,
// //   },

// //   verificationRow: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     marginBottom: 9,
// //   },

// //   verificationBadge: {
// //     paddingHorizontal: 9,
// //     paddingVertical: 4,
// //     borderRadius: 7,
// //     marginLeft: 5,
// //   },

// //   verificationText: {
// //     fontSize: 11,
// //     fontWeight: "700",
// //     textTransform: "capitalize",
// //   },

// //   // AVAILABLE COURSE

// //   availableCard: {
// //     backgroundColor: "#FFFFFF",
// //     borderRadius: 14,
// //     padding: 16,
// //     marginBottom: 10,
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //     flexDirection: "row",
// //     alignItems: "center",
// //     justifyContent: "space-between",
// //   },

// //   availableLeft: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     flex: 1,
// //     marginRight: 10,
// //   },

// //   availableIconBox: {
// //     width: 36,
// //     height: 36,
// //     borderRadius: 10,
// //     backgroundColor: "#EEF2FF",
// //     justifyContent: "center",
// //     alignItems: "center",
// //     marginRight: 12,
// //   },

// //   availableName: {
// //     fontSize: 14,
// //     fontWeight: "600",
// //     color: "#1E293B",
// //     flex: 1,
// //   },

// //   availableRate: {
// //     fontSize: 11,
// //     color: "#64748B",
// //     marginTop: 4,
// //   },

// //   // EMPTY

// //   emptyContainer: {
// //     alignItems: "center",
// //     justifyContent: "center",
// //     paddingVertical: 48,
// //     paddingHorizontal: 24,
// //   },

// //   emptyIconCircle: {
// //     width: 72,
// //     height: 72,
// //     borderRadius: 36,
// //     backgroundColor: "#F1F5F9",
// //     justifyContent: "center",
// //     alignItems: "center",
// //     marginBottom: 16,
// //   },

// //   emptyTitle: {
// //     fontSize: 16,
// //     fontWeight: "700",
// //     color: "#0F172A",
// //     marginBottom: 6,
// //   },

// //   emptySubtext: {
// //     fontSize: 13,
// //     color: "#64748B",
// //     textAlign: "center",
// //     lineHeight: 18,
// //   },

// //   // FLOATING BUTTON

// //   floatingBtn: {
// //     position: "absolute",
// //     right: 20,
// //     bottom: 80,
// //     width: 56,
// //     height: 56,
// //     borderRadius: 28,
// //     backgroundColor: PRIMARY,
// //     justifyContent: "center",
// //     alignItems: "center",
// //     ...Platform.select({
// //       ios: {
// //         shadowColor: PRIMARY,
// //         shadowOffset: { width: 0, height: 6 },
// //         shadowOpacity: 0.35,
// //         shadowRadius: 10,
// //       },
// //       android: {
// //         elevation: 6,
// //       },
// //     }),
// //   },

// //   // MODAL

// //   modalOverlay: {
// //     flex: 1,
// //     backgroundColor: "rgba(15, 23, 42, 0.6)",
// //     justifyContent: "center",
// //     alignItems: "center",
// //     padding: 20,
// //   },

// //   modalCard: {
// //     width: "100%",
// //     maxHeight: "90%",
// //     backgroundColor: "#FFFFFF",
// //     borderRadius: 20,
// //     padding: 24,
// //     ...Platform.select({
// //       ios: {
// //         shadowColor: "#0F172A",
// //         shadowOffset: { width: 0, height: 10 },
// //         shadowOpacity: 0.15,
// //         shadowRadius: 20,
// //       },
// //       android: {
// //         elevation: 8,
// //       },
// //     }),
// //   },

// //   modalHeader: {
// //     marginBottom: 20,
// //   },

// //   modalTitle: {
// //     fontSize: 18,
// //     fontWeight: "700",
// //     color: "#0F172A",
// //   },

// //   modalCourseName: {
// //     fontSize: 14,
// //     color: PRIMARY,
// //     fontWeight: "600",
// //     marginTop: 4,
// //   },

// //   // INPUTS

// //   inputGroup: {
// //     marginBottom: 16,
// //   },

// //   inputLabel: {
// //     fontSize: 12,
// //     fontWeight: "600",
// //     color: "#475569",
// //     marginBottom: 6,
// //     textTransform: "uppercase",
// //     letterSpacing: 0.4,
// //   },

// //   inputWrapper: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     backgroundColor: "#F8FAFC",
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //     borderRadius: 12,
// //     paddingHorizontal: 12,
// //     minHeight: 48,
// //   },

// //   inputIcon: {
// //     marginRight: 8,
// //   },

// //   textInput: {
// //     flex: 1,
// //     fontSize: 15,
// //     color: "#0F172A",
// //     fontWeight: "600",
// //     paddingVertical: 10,
// //   },

// //   helperText: {
// //     fontSize: 11,
// //     color: "#94A3B8",
// //     marginTop: 5,
// //     lineHeight: 16,
// //   },

// //   // TRANSCRIPT PICKER

// //   transcriptPickerBox: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     backgroundColor: "#F8FAFC",
// //     borderWidth: 1,
// //     borderColor: "#CBD5E1",
// //     borderStyle: "dashed",
// //     borderRadius: 10,
// //     paddingHorizontal: 12,
// //     paddingVertical: 12,
// //     marginTop: 7,
// //   },

// //   transcriptPickerBoxSelected: {
// //     borderColor: PRIMARY,
// //     borderStyle: "solid",
// //     backgroundColor: "#F0FDFA",
// //   },

// //   transcriptPickerText: {
// //     flex: 1,
// //     fontSize: 12,
// //     color: "#475569",
// //     marginHorizontal: 10,
// //   },

// //   // RATE RANGE

// //   rateRangeBox: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     backgroundColor: "#F1F5F9",
// //     borderRadius: 8,
// //     paddingHorizontal: 10,
// //     paddingVertical: 8,
// //     marginTop: 7,
// //   },

// //   rateRangeText: {
// //     fontSize: 11,
// //     color: "#64748B",
// //     marginLeft: 6,
// //     fontWeight: "500",
// //     flex: 1,
// //   },

// //   rateRangeErrorBox: {
// //     flexDirection: "row",
// //     alignItems: "flex-start",
// //     backgroundColor: "#FEF2F2",
// //     borderRadius: 8,
// //     paddingHorizontal: 10,
// //     paddingVertical: 9,
// //     marginTop: 7,
// //     borderWidth: 1,
// //     borderColor: "#FECACA",
// //   },

// //   rateRangeErrorText: {
// //     fontSize: 11,
// //     color: "#B91C1C",
// //     marginLeft: 6,
// //     fontWeight: "500",
// //     lineHeight: 16,
// //   },

// //   retryRateButton: {
// //     alignSelf: "flex-start",
// //     marginTop: 7,
// //     marginLeft: 6,
// //     paddingHorizontal: 12,
// //     paddingVertical: 5,
// //     borderRadius: 6,
// //     backgroundColor: "#FEE2E2",
// //   },

// //   retryRateButtonText: {
// //     fontSize: 11,
// //     fontWeight: "700",
// //     color: "#B91C1C",
// //   },

// //   // PROGRAMMING

// //   programmingBox: {
// //     backgroundColor: "#F8FAFC",
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //     borderRadius: 12,
// //     padding: 12,
// //     marginBottom: 16,
// //   },

// //   programmingDetails: {
// //     backgroundColor: "#F8FAFC",
// //     borderRadius: 12,
// //     padding: 12,
// //     marginBottom: 12,
// //     borderWidth: 1,
// //     borderColor: "#DCEAE7",
// //   },

// //   checkboxRow: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     minHeight: 36,
// //   },

// //   checkboxText: {
// //     fontSize: 13,
// //     fontWeight: "600",
// //     color: "#334155",
// //     marginLeft: 9,
// //     flex: 1,
// //   },

// //   programmingHelper: {
// //     fontSize: 11,
// //     color: "#94A3B8",
// //     marginLeft: 34,
// //     marginTop: 3,
// //     lineHeight: 16,
// //   },

// //   labBox: {
// //     backgroundColor: "#FFFFFF",
// //     borderRadius: 10,
// //     padding: 10,
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //   },

// //   labTitle: {
// //     fontSize: 12,
// //     fontWeight: "700",
// //     color: "#475569",
// //     marginBottom: 6,
// //     textTransform: "uppercase",
// //   },

// //   // MODAL BUTTONS

// //   modalButtons: {
// //     flexDirection: "row",
// //     marginTop: 8,
// //     marginBottom: 5,
// //   },

// //   cancelBtn: {
// //     flex: 1,
// //     height: 48,
// //     borderRadius: 12,
// //     backgroundColor: "#F1F5F9",
// //     justifyContent: "center",
// //     alignItems: "center",
// //     marginRight: 6,
// //   },

// //   saveBtn: {
// //     flex: 1,
// //     height: 48,
// //     borderRadius: 12,
// //     backgroundColor: PRIMARY,
// //     justifyContent: "center",
// //     alignItems: "center",
// //     marginLeft: 6,
// //   },

// //   disabledButton: {
// //     opacity: 0.6,
// //   },

// //   cancelText: {
// //     fontSize: 14,
// //     fontWeight: "600",
// //     color: "#64748B",
// //   },

// //   saveText: {
// //     fontSize: 14,
// //     fontWeight: "700",
// //     color: "#FFFFFF",
// //   },

// //   // BOTTOM NAVIGATION

// //   bottomNav: {
// //     flexDirection: "row",
// //     height: 60,
// //     backgroundColor: "#FFFFFF",
// //     borderTopWidth: 1,
// //     borderTopColor: "#F1F5F9",
// //     position: "absolute",
// //     bottom: 0,
// //     left: 0,
// //     right: 0,
// //   },

// //   navItem: {
// //     flex: 1,
// //     justifyContent: "center",
// //     alignItems: "center",
// //   },

// //   inactiveTab: {
// //     fontSize: 11,
// //     fontWeight: "500",
// //     color: "#94A3B8",
// //     marginTop: 2,
// //   },

// //   activeTab: {
// //     fontSize: 11,
// //     fontWeight: "700",
// //     color: PRIMARY,
// //     marginTop: 2,
// //   },
// // });


















































// // // import React, { useEffect, useState } from "react";
// // // import {
// // //   View,
// // //   Text,
// // //   StyleSheet,
// // //   SafeAreaView,
// // //   TouchableOpacity,
// // //   Image,
// // //   ScrollView,
// // //   Alert,
// // //   Modal,
// // //   TextInput,
// // //   StatusBar,
// // //   Platform,
// // //   ActivityIndicator,
// // // } from "react-native";

// // // import Icon from "react-native-vector-icons/MaterialIcons";
// // // import AsyncStorage from "@react-native-async-storage/async-storage";
// // // import colors from "../utils/colors";
// // // import { BASE_URL } from "../../config/api";

// // // const PRIMARY = colors.primary || "#1E8E7E";

// // // const TutorAddSubject = ({ navigation }) => {
// // //   // =========================================================
// // //   // COURSES
// // //   // =========================================================

// // //   const [myCourses, setMyCourses] = useState([]);
// // //   const [totalCourses, setTotalCourses] = useState(0);
// // //   const [availableCourses, setAvailableCourses] = useState([]);
// // //   const [showCourses, setShowCourses] = useState(false);

// // //   // =========================================================
// // //   // MODAL
// // //   // =========================================================

// // //   const [gradeModalVisible, setGradeModalVisible] = useState(false);
// // //   const [selectedCourse, setSelectedCourse] = useState(null);

// // //   // =========================================================
// // //   // COURSE DETAILS
// // //   // =========================================================

// // //   const [grade, setGrade] = useState("");
// // //   const [institute, setInstitute] = useState("");
// // //   const [hourlyRate, setHourlyRate] = useState("");
// // //   const [previousTeacher, setPreviousTeacher] = useState("");
// // //   const [studyYear, setStudyYear] = useState("");

// // //   // =========================================================
// // //   // PROGRAMMING SUBJECT DETAILS
// // //   // =========================================================

// // //   const [isProgrammingSubject, setIsProgrammingSubject] =
// // //     useState(false);

// // //   const [programmingLanguage, setProgrammingLanguage] =
// // //     useState("");

// // //   const [labCompleted, setLabCompleted] = useState(false);

// // //   // =========================================================
// // //   // ADMIN HOURLY RATE
// // //   // =========================================================

// // //   const [minRate, setMinRate] = useState(null);
// // //   const [maxRate, setMaxRate] = useState(null);

// // //   const [loadingRateRange, setLoadingRateRange] = useState(false);
// // //   const [rateRangeError, setRateRangeError] = useState("");

// // //   // =========================================================
// // //   // LOADING
// // //   // =========================================================

// // //   const [saving, setSaving] = useState(false);
// // //   const [loadingCourses, setLoadingCourses] = useState(false);
// // //   const [loadingMyCourses, setLoadingMyCourses] = useState(false);

// // //   useEffect(() => {
// // //     fetchMyCourses();
// // //   }, []);

// // //   // =========================================================
// // //   // HELPERS
// // //   // =========================================================

// // //   const getCourseId = (course) => {
// // //     return (
// // //       course?.course_id ??
// // //       course?.courseId ??
// // //       course?.id
// // //     );
// // //   };

// // //   const getCourseName = (course) => {
// // //     return (
// // //       course?.course_name ||
// // //       course?.courseTitle ||
// // //       course?.course_title ||
// // //       "Course"
// // //     );
// // //   };

// // //   const getResponseData = async (response) => {
// // //     const text = await response.text();

// // //     if (!text) return {};

// // //     try {
// // //       return JSON.parse(text);
// // //     } catch {
// // //       return { message: text };
// // //     }
// // //   };

// // //   const getValue = (value, fallback = "Not available") => {
// // //     if (value === null || value === undefined || value === "") {
// // //       return fallback;
// // //     }

// // //     return String(value);
// // //   };

// // //   const getGradeColor = (g) => {
// // //     switch (String(g || "").toUpperCase()) {
// // //       case "A":
// // //         return "#10B981";
// // //       case "B":
// // //         return "#3B82F6";
// // //       case "C":
// // //         return "#F59E0B";
// // //       case "D":
// // //         return "#EF4444";
// // //       case "F":
// // //         return "#DC2626";
// // //       default:
// // //         return "#64748B";
// // //     }
// // //   };

// // //   const getVerificationColor = (status) => {
// // //     switch (String(status || "").toLowerCase()) {
// // //       case "verified":
// // //       case "approved":
// // //         return "#10B981";

// // //       case "rejected":
// // //       case "failed":
// // //         return "#EF4444";

// // //       case "pending":
// // //         return "#F59E0B";

// // //       default:
// // //         return "#64748B";
// // //     }
// // //   };

// // //   const formatDate = (dateValue) => {
// // //     if (!dateValue) return "Not available";

// // //     const date = new Date(dateValue);

// // //     if (Number.isNaN(date.getTime())) {
// // //       return String(dateValue);
// // //     }

// // //     return date.toLocaleDateString();
// // //   };

// // //   // =========================================================
// // //   // RESET FORM
// // //   // =========================================================

// // //   const resetForm = () => {
// // //     setSelectedCourse(null);

// // //     setGrade("");
// // //     setInstitute("");
// // //     setHourlyRate("");

// // //     setPreviousTeacher("");
// // //     setStudyYear("");

// // //     setIsProgrammingSubject(false);
// // //     setProgrammingLanguage("");
// // //     setLabCompleted(false);

// // //     setMinRate(null);
// // //     setMaxRate(null);

// // //     setLoadingRateRange(false);
// // //     setRateRangeError("");
// // //   };

// // //   // =========================================================
// // //   // GET MY COURSES
// // //   // =========================================================

// // //   const fetchMyCourses = async () => {
// // //     try {
// // //       setLoadingMyCourses(true);

// // //       const token = await AsyncStorage.getItem("token");

// // //       if (!token) {
// // //         Alert.alert(
// // //           "Session Expired",
// // //           "Please login again."
// // //         );
// // //         return;
// // //       }

// // //       const res = await fetch(
// // //         `${BASE_URL}/Tutor/my-courses`,
// // //         {
// // //           method: "GET",
// // //           headers: {
// // //             Authorization: `Bearer ${token}`,
// // //             Accept: "application/json",
// // //           },
// // //         }
// // //       );

// // //       const data = await getResponseData(res);

// // //       console.log("My Courses API Response:", data);

// // //       if (res.ok) {
// // //         const courses = Array.isArray(data.courses)
// // //           ? data.courses
// // //           : [];

// // //         setMyCourses(courses);

// // //         setTotalCourses(
// // //           data.total_courses ?? courses.length
// // //         );
// // //       } else {
// // //         console.log("My Courses Error:", data);

// // //         Alert.alert(
// // //           "Error",
// // //           data.message || "Unable to load your courses."
// // //         );
// // //       }
// // //     } catch (error) {
// // //       console.log("Fetch My Courses Error:", error);

// // //       Alert.alert(
// // //         "Connection Error",
// // //         "Unable to load your courses. Please try again."
// // //       );
// // //     } finally {
// // //       setLoadingMyCourses(false);
// // //     }
// // //   };

// // //   // =========================================================
// // //   // GET ALL AVAILABLE COURSES
// // //   // =========================================================

// // //   const fetchAllCourses = async () => {
// // //     try {
// // //       setLoadingCourses(true);

// // //       const token = await AsyncStorage.getItem("token");

// // //       if (!token) {
// // //         Alert.alert(
// // //           "Session Expired",
// // //           "Please login again."
// // //         );
// // //         return;
// // //       }

// // //       const res = await fetch(
// // //         `${BASE_URL}/Tutor/all-courses`,
// // //         {
// // //           method: "GET",
// // //           headers: {
// // //             Authorization: `Bearer ${token}`,
// // //             Accept: "application/json",
// // //           },
// // //         }
// // //       );

// // //       const data = await getResponseData(res);

// // //       if (res.ok) {
// // //         setAvailableCourses(
// // //           Array.isArray(data)
// // //             ? data
// // //             : Array.isArray(data.courses)
// // //             ? data.courses
// // //             : []
// // //         );

// // //         setShowCourses(true);
// // //       } else {
// // //         console.log("All Courses Error:", data);

// // //         Alert.alert(
// // //           "Error",
// // //           data.message || "Unable to load available courses."
// // //         );
// // //       }
// // //     } catch (error) {
// // //       console.log("Fetch All Courses Error:", error);

// // //       Alert.alert(
// // //         "Error",
// // //         "Unable to connect to the server."
// // //       );
// // //     } finally {
// // //       setLoadingCourses(false);
// // //     }
// // //   };

// // //   // =========================================================
// // //   // GET COURSE MINIMUM AND MAXIMUM HOURLY RATE
// // //   // NEW BACKEND API
// // //   // GET: /Tutor/course-rate-range/{courseId}
// // //   // =========================================================

// // //   const fetchCourseRateRange = async (courseId) => {
// // //     try {
// // //       setLoadingRateRange(true);
// // //       setRateRangeError("");

// // //       setMinRate(null);
// // //       setMaxRate(null);

// // //       const token = await AsyncStorage.getItem("token");

// // //       if (!token) {
// // //         setRateRangeError(
// // //           "Your session has expired. Please login again."
// // //         );

// // //         Alert.alert(
// // //           "Session Expired",
// // //           "Please login again."
// // //         );

// // //         return false;
// // //       }

// // //       const res = await fetch(
// // //         `${BASE_URL}/Tutor/course-rate-range/${courseId}`,
// // //         {
// // //           method: "GET",
// // //           headers: {
// // //             Authorization: `Bearer ${token}`,
// // //             Accept: "application/json",
// // //           },
// // //         }
// // //       );

// // //       const data = await getResponseData(res);

// // //       console.log(
// // //         "Course Rate Range API Response:",
// // //         data
// // //       );

// // //       if (!res.ok) {
// // //         setRateRangeError(
// // //           data.message ||
// // //             "Unable to fetch the hourly rate range."
// // //         );

// // //         return false;
// // //       }

// // //       // BACKEND RESPONSE:
// // //       //
// // //       // {
// // //       //   message: "Course rate range fetched successfully.",
// // //       //   course_id: 1,
// // //       //   course_title: "Programming Fundamentals",
// // //       //   min_hourly_rate: 500,
// // //       //   max_hourly_rate: 2500
// // //       // }

// // //       const minimum = Number(data.min_hourly_rate);
// // //       const maximum = Number(data.max_hourly_rate);

// // //       // VALIDATE API RESPONSE

// // //       if (
// // //         data.min_hourly_rate === null ||
// // //         data.min_hourly_rate === undefined ||
// // //         data.max_hourly_rate === null ||
// // //         data.max_hourly_rate === undefined ||
// // //         !Number.isFinite(minimum) ||
// // //         !Number.isFinite(maximum) ||
// // //         minimum < 0 ||
// // //         maximum < minimum
// // //       ) {
// // //         setRateRangeError(
// // //           "The administrator has not configured a valid rate range for this course."
// // //         );

// // //         return false;
// // //       }

// // //       // SAVE ADMIN RATE RANGE

// // //       setMinRate(minimum);
// // //       setMaxRate(maximum);

// // //       console.log("Minimum Hourly Rate:", minimum);
// // //       console.log("Maximum Hourly Rate:", maximum);

// // //       return true;

// // //     } catch (error) {
// // //       console.log(
// // //         "Fetch Course Rate Range Error:",
// // //         error
// // //       );

// // //       setRateRangeError(
// // //         "Unable to connect to the server while fetching the course rate range."
// // //       );

// // //       return false;

// // //     } finally {
// // //       setLoadingRateRange(false);
// // //     }
// // //   };

// // //   // =========================================================
// // //   // OPEN COURSE DETAILS MODAL
// // //   // FETCH RATE RANGE WHEN COURSE IS SELECTED
// // //   // =========================================================

// // //   const openGradeDialog = async (course) => {
// // //     resetForm();

// // //     setSelectedCourse(course);

// // //     setGradeModalVisible(true);

// // //     const courseId = Number(getCourseId(course));

// // //     if (!Number.isInteger(courseId) || courseId <= 0) {
// // //       setRateRangeError(
// // //         "Invalid course ID. Please select the course again."
// // //       );

// // //       return;
// // //     }

// // //     // FETCH ADMIN MINIMUM / MAXIMUM RATE

// // //     await fetchCourseRateRange(courseId);
// // //   };

// // //   // =========================================================
// // //   // CHECKBOXES
// // //   // =========================================================

// // //   const toggleProgrammingSubject = () => {
// // //     const newValue = !isProgrammingSubject;

// // //     setIsProgrammingSubject(newValue);

// // //     if (!newValue) {
// // //       setProgrammingLanguage("");
// // //       setLabCompleted(false);
// // //     }
// // //   };

// // //   const toggleLabCompleted = () => {
// // //     setLabCompleted((previous) => !previous);
// // //   };

// // //   const renderCheckbox = (checked, onPress, label) => (
// // //     <TouchableOpacity
// // //       style={styles.checkboxRow}
// // //       activeOpacity={0.7}
// // //       onPress={onPress}
// // //     >
// // //       <Icon
// // //         name={
// // //           checked
// // //             ? "check-box"
// // //             : "check-box-outline-blank"
// // //         }
// // //         size={25}
// // //         color={checked ? PRIMARY : "#94A3B8"}
// // //       />

// // //       <Text style={styles.checkboxText}>
// // //         {label}
// // //       </Text>
// // //     </TouchableOpacity>
// // //   );

// // //   // =========================================================
// // //   // ADD COURSE
// // //   // =========================================================

// // //   const addCourse = async () => {
// // //     if (saving) return;

// // //     if (!selectedCourse) {
// // //       Alert.alert(
// // //         "Error",
// // //         "Please select a course."
// // //       );

// // //       return;
// // //     }

// // //     // COURSE ID

// // //     const courseId = Number(getCourseId(selectedCourse));

// // //     if (!Number.isInteger(courseId) || courseId <= 0) {
// // //       Alert.alert(
// // //         "Invalid Course",
// // //         "Please select a valid course."
// // //       );

// // //       return;
// // //     }

// // //     // GRADE

// // //     const enteredGrade = grade.trim().toUpperCase();

// // //     if (!["A", "B", "C", "D", "F"].includes(enteredGrade)) {
// // //       Alert.alert(
// // //         "Invalid Grade",
// // //         "Please enter A, B, C, D or F."
// // //       );

// // //       return;
// // //     }

// // //     // INSTITUTE

// // //     const enteredInstitute = institute.trim();

// // //     if (!enteredInstitute) {
// // //       Alert.alert(
// // //         "Institute Required",
// // //         "Please enter your institute."
// // //       );

// // //       return;
// // //     }

// // //     if (enteredInstitute.length > 150) {
// // //       Alert.alert(
// // //         "Invalid Institute",
// // //         "Institute name cannot exceed 150 characters."
// // //       );

// // //       return;
// // //     }

// // //     // =====================================================
// // //     // ADMIN RATE RANGE MUST BE FETCHED BEFORE ADDING COURSE
// // //     // =====================================================

// // //     if (loadingRateRange) {
// // //       Alert.alert(
// // //         "Please Wait",
// // //         "Course hourly rate range is still loading."
// // //       );

// // //       return;
// // //     }

// // //     if (
// // //       rateRangeError ||
// // //       minRate === null ||
// // //       maxRate === null ||
// // //       !Number.isFinite(minRate) ||
// // //       !Number.isFinite(maxRate)
// // //     ) {
// // //       Alert.alert(
// // //         "Rate Range Not Available",
// // //         "Please load the course's minimum and maximum hourly rate before saving."
// // //       );

// // //       return;
// // //     }

// // //     // =====================================================
// // //     // HOURLY RATE
// // //     // =====================================================

// // //     const rate = Number(hourlyRate);

// // //     if (!Number.isFinite(rate) || rate <= 0) {
// // //       Alert.alert(
// // //         "Invalid Hourly Rate",
// // //         "Please enter a valid hourly rate."
// // //       );

// // //       return;
// // //     }

// // //     // =====================================================
// // //     // CHECK ADMIN MINIMUM / MAXIMUM RATE
// // //     // =====================================================

// // //     if (rate < minRate || rate > maxRate) {
// // //       Alert.alert(
// // //         "Invalid Hourly Rate",
// // //         `You can set hourly rate between Rs. ${minRate} and Rs. ${maxRate}.`
// // //       );

// // //       return;
// // //     }

// // //     // PREVIOUS TEACHER

// // //     const enteredPreviousTeacher = previousTeacher.trim();

// // //     if (!enteredPreviousTeacher) {
// // //       Alert.alert(
// // //         "Previous Teacher Required",
// // //         "Please enter the name of your previous teacher."
// // //       );

// // //       return;
// // //     }

// // //     if (enteredPreviousTeacher.length > 150) {
// // //       Alert.alert(
// // //         "Invalid Teacher Name",
// // //         "Teacher name cannot exceed 150 characters."
// // //       );

// // //       return;
// // //     }

// // //     // STUDY YEAR

// // //     let enteredStudyYear = null;

// // //     if (studyYear.trim() !== "") {
// // //       const year = Number(studyYear);

// // //       if (
// // //         !Number.isInteger(year) ||
// // //         year < 1900 ||
// // //         year > new Date().getFullYear()
// // //       ) {
// // //         Alert.alert(
// // //           "Invalid Study Year",
// // //           "Please enter a valid study year."
// // //         );

// // //         return;
// // //       }

// // //       enteredStudyYear = year;
// // //     }

// // //     // PROGRAMMING SUBJECT

// // //     let enteredProgrammingLanguage = null;
// // //     let enteredLabCompleted = null;

// // //     if (isProgrammingSubject) {
// // //       enteredProgrammingLanguage = programmingLanguage.trim();

// // //       if (!enteredProgrammingLanguage) {
// // //         Alert.alert(
// // //           "Programming Language Required",
// // //           "Please enter the programming language."
// // //         );

// // //         return;
// // //       }

// // //       if (enteredProgrammingLanguage.length > 100) {
// // //         Alert.alert(
// // //           "Invalid Programming Language",
// // //           "Programming language cannot exceed 100 characters."
// // //         );

// // //         return;
// // //       }

// // //       enteredLabCompleted = labCompleted;
// // //     }

// // //     // =====================================================
// // //     // API REQUEST
// // //     // POST: /Tutor/add-courses
// // //     // =====================================================

// // //     try {
// // //       setSaving(true);

// // //       const token = await AsyncStorage.getItem("token");

// // //       if (!token) {
// // //         Alert.alert(
// // //           "Session Expired",
// // //           "Please login again."
// // //         );

// // //         return;
// // //       }

// // //       const requestBody = {
// // //         courses: [
// // //           {
// // //             courseId: courseId,
// // //             grade: enteredGrade,
// // //             institute: enteredInstitute,
// // //             hourlyRate: rate,
// // //             previousTeacher: enteredPreviousTeacher,
// // //             studyYear: enteredStudyYear,
// // //             isProgrammingSubject: isProgrammingSubject,
// // //             programmingLanguage: enteredProgrammingLanguage,
// // //             labCompleted: enteredLabCompleted,
// // //           },
// // //         ],
// // //       };

// // //       console.log(
// // //         "Add Course Request:",
// // //         JSON.stringify(requestBody, null, 2)
// // //       );

// // //       const res = await fetch(
// // //         `${BASE_URL}/Tutor/add-courses`,
// // //         {
// // //           method: "POST",
// // //           headers: {
// // //             "Content-Type": "application/json",
// // //             Authorization: `Bearer ${token}`,
// // //             Accept: "application/json",
// // //           },
// // //           body: JSON.stringify(requestBody),
// // //         }
// // //       );

// // //       const data = await getResponseData(res);

// // //       console.log(
// // //         "Add Course Response:",
// // //         data
// // //       );

// // //       if (res.ok) {
// // //         const courseName = getCourseName(selectedCourse);

// // //         setGradeModalVisible(false);
// // //         setShowCourses(false);

// // //         resetForm();

// // //         await fetchMyCourses();

// // //         Alert.alert(
// // //           "Success",
// // //           `${courseName} added successfully.\n\nAdded: ${
// // //             data.added ?? 1
// // //           }\nSkipped: ${data.skipped ?? 0}`
// // //         );

// // //       } else {
// // //         if (
// // //           data?.minRate !== undefined &&
// // //           data?.maxRate !== undefined
// // //         ) {
// // //           Alert.alert(
// // //             "Invalid Hourly Rate",
// // //             data.message ||
// // //               `Allowed rate: Rs. ${data.minRate} - Rs. ${data.maxRate} / hour.`
// // //           );

// // //         } else {
// // //           Alert.alert(
// // //             "Error",
// // //             data.message || "Unable to add course."
// // //           );
// // //         }
// // //       }

// // //     } catch (error) {
// // //       console.log(
// // //         "Add Course Error:",
// // //         error
// // //       );

// // //       Alert.alert(
// // //         "Error",
// // //         "Something went wrong while adding the course."
// // //       );

// // //     } finally {
// // //       setSaving(false);
// // //     }
// // //   };

// // //   // =========================================================
// // //   // RENDER COURSE INFORMATION ROW
// // //   // =========================================================

// // //   const renderDetailRow = (
// // //     icon,
// // //     label,
// // //     value,
// // //     valueColor = "#64748B"
// // //   ) => (
// // //     <View style={styles.informationRow}>
// // //       <Icon
// // //         name={icon}
// // //         size={15}
// // //         color="#64748B"
// // //       />

// // //       <Text style={styles.informationLabel}>
// // //         {label}:
// // //       </Text>

// // //       <Text
// // //         style={[
// // //           styles.informationValue,
// // //           { color: valueColor },
// // //         ]}
// // //       >
// // //         {getValue(value)}
// // //       </Text>
// // //     </View>
// // //   );

// // //   // =========================================================
// // //   // RENDER MY COURSE CARD
// // //   // =========================================================

// // //   const renderMyCourseCard = (course, index) => {
// // //     const programming =
// // //       course.is_programming_subject ??
// // //       course.isProgrammingSubject ??
// // //       false;

// // //     const verificationStatus =
// // //       course.grade_verification_status ??
// // //       course.gradeVerificationStatus ??
// // //       "Pending";

// // //     const language =
// // //       course.programming_language ??
// // //       course.programmingLanguage;

// // //     const labValue =
// // //       course.lab_completed ??
// // //       course.labCompleted;

// // //     return (
// // //       <View
// // //         key={course.course_id ?? course.courseId ?? index}
// // //         style={styles.courseCard}
// // //       >
// // //         {/* COURSE HEADER */}

// // //         <View style={styles.cardHeader}>
// // //           <View style={styles.courseIconBox}>
// // //             <Icon
// // //               name="menu-book"
// // //               size={21}
// // //               color={PRIMARY}
// // //             />
// // //           </View>

// // //           <View style={styles.courseInfo}>
// // //             <Text
// // //               style={styles.courseName}
// // //               numberOfLines={2}
// // //             >
// // //               {getCourseName(course)}
// // //             </Text>

// // //             <Text style={styles.courseIdText}>
// // //               Course ID: {course.course_id ?? course.courseId}
// // //             </Text>
// // //           </View>

// // //           <View
// // //             style={[
// // //               styles.gradeBadge,
// // //               {
// // //                 backgroundColor:
// // //                   `${getGradeColor(course.grade)}15`,
// // //               },
// // //             ]}
// // //           >
// // //             <Text
// // //               style={[
// // //                 styles.gradeText,
// // //                 { color: getGradeColor(course.grade) },
// // //               ]}
// // //             >
// // //               Grade {getValue(course.grade, "-")}
// // //             </Text>
// // //           </View>
// // //         </View>

// // //         <View style={styles.cardDivider} />

// // //         {/* BASIC COURSE INFORMATION */}

// // //         <Text style={styles.cardSectionTitle}>
// // //           Course Information
// // //         </Text>

// // //         {renderDetailRow(
// // //           "account-balance",
// // //           "Institute",
// // //           course.institute
// // //         )}

// // //         {renderDetailRow(
// // //           "payments",
// // //           "Hourly Rate",
// // //           `Rs. ${course.hourly_rate ?? course.hourlyRate ?? 0} / hour`,
// // //           "#10B981"
// // //         )}

// // //         {/* PREVIOUS TEACHER */}

// // //         <View style={styles.cardDivider} />

// // //         <Text style={styles.cardSectionTitle}>
// // //           Previous Teacher Information
// // //         </Text>

// // //         {renderDetailRow(
// // //           "person",
// // //           "Teacher",
// // //           course.previous_teacher ??
// // //             course.previousTeacher
// // //         )}

// // //         {renderDetailRow(
// // //           "account-balance",
// // //           "Teacher Institute",
// // //           course.previous_teacher_institute ??
// // //             course.previousTeacherInstitute
// // //         )}

// // //         {renderDetailRow(
// // //           "calendar-today",
// // //           "Study Year",
// // //           course.study_year ??
// // //             course.studyYear
// // //         )}

// // //         {renderDetailRow(
// // //           "description",
// // //           "Description",
// // //           course.previous_teacher_description ??
// // //             course.previousTeacherDescription
// // //         )}

// // //         {/* PROGRAMMING INFORMATION */}

// // //         <View style={styles.cardDivider} />

// // //         <Text style={styles.cardSectionTitle}>
// // //           Programming Information
// // //         </Text>

// // //         {renderDetailRow(
// // //           "code",
// // //           "Programming Subject",
// // //           programming ? "Yes" : "No",
// // //           programming ? "#10B981" : "#64748B"
// // //         )}

// // //         {programming && (
// // //           <>
// // //             {renderDetailRow(
// // //               "code",
// // //               "Programming Language",
// // //               language
// // //             )}

// // //             {renderDetailRow(
// // //               "science",
// // //               "Lab Completed",
// // //               labValue === true
// // //                 ? "Yes"
// // //                 : labValue === false
// // //                 ? "No"
// // //                 : "Not available",
// // //               labValue === true ? "#10B981" : "#F59E0B"
// // //             )}
// // //           </>
// // //         )}

// // //         {/* GRADE VERIFICATION */}

// // //         <View style={styles.cardDivider} />

// // //         <Text style={styles.cardSectionTitle}>
// // //           Grade Verification
// // //         </Text>

// // //         <View style={styles.verificationRow}>
// // //           <Icon
// // //             name="verified-user"
// // //             size={16}
// // //             color={getVerificationColor(verificationStatus)}
// // //           />

// // //           <Text style={styles.informationLabel}>
// // //             Status:
// // //           </Text>

// // //           <View
// // //             style={[
// // //               styles.verificationBadge,
// // //               {
// // //                 backgroundColor:
// // //                   `${getVerificationColor(verificationStatus)}15`,
// // //               },
// // //             ]}
// // //           >
// // //             <Text
// // //               style={[
// // //                 styles.verificationText,
// // //                 {
// // //                   color: getVerificationColor(
// // //                     verificationStatus
// // //                   ),
// // //                 },
// // //               ]}
// // //             >
// // //               {verificationStatus}
// // //             </Text>
// // //           </View>
// // //         </View>

// // //         {renderDetailRow(
// // //           "person",
// // //           "Verified By",
// // //           course.verified_by ?? course.verifiedBy
// // //         )}

// // //         {renderDetailRow(
// // //           "event",
// // //           "Verified Date",
// // //           formatDate(
// // //             course.verified_date ?? course.verifiedDate
// // //           )
// // //         )}

// // //         {renderDetailRow(
// // //           "comment",
// // //           "Remarks",
// // //           course.verification_remarks ??
// // //             course.verificationRemarks
// // //         )}
// // //       </View>
// // //     );
// // //   };

// // //   // =========================================================
// // //   // MAIN UI
// // //   // =========================================================

// // //   return (
// // //     <SafeAreaView style={styles.container}>
// // //       <StatusBar
// // //         backgroundColor="#FFFFFF"
// // //         barStyle="dark-content"
// // //       />

// // //       {/* HEADER */}

// // //       <View style={styles.header}>
// // //         <TouchableOpacity
// // //           style={styles.iconBtn}
// // //           activeOpacity={0.7}
// // //           onPress={() => navigation.navigate("TutorDrawer")}
// // //         >
// // //           <Icon
// // //             name="menu"
// // //             size={22}
// // //             color={PRIMARY}
// // //           />
// // //         </TouchableOpacity>

// // //         <View style={styles.headerCenter}>
// // //           <Image
// // //             source={require("../../../assets/images/logo.png")}
// // //             style={styles.logoImage}
// // //             resizeMode="contain"
// // //           />

// // //           <Text style={styles.logoText}>
// // //             House of Tutor
// // //           </Text>
// // //         </View>

// // //         <View style={{ width: 40 }} />
// // //       </View>

// // //       {/* MAIN CONTENT */}

// // //       <View style={styles.content}>
// // //         {!showCourses ? (
// // //           <>
// // //             {/* MY COURSES HEADER */}

// // //             <View style={styles.sectionHeader}>
// // //               <View>
// // //                 <Text style={styles.sectionTitle}>
// // //                   My Courses
// // //                 </Text>

// // //                 <Text style={styles.sectionSubtitle}>
// // //                   Subjects you are currently offering
// // //                 </Text>
// // //               </View>

// // //               <View style={styles.countBadge}>
// // //                 <Text style={styles.countBadgeText}>
// // //                   {totalCourses}
// // //                 </Text>
// // //               </View>
// // //             </View>

// // //             {/* MY COURSES LIST */}

// // //             <ScrollView
// // //               showsVerticalScrollIndicator={false}
// // //               contentContainerStyle={styles.scrollList}
// // //             >
// // //               {loadingMyCourses ? (
// // //                 <View style={styles.loadingContainer}>
// // //                   <ActivityIndicator
// // //                     size="large"
// // //                     color={PRIMARY}
// // //                   />

// // //                   <Text style={styles.loadingText}>
// // //                     Loading your courses...
// // //                   </Text>
// // //                 </View>
// // //               ) : myCourses.length > 0 ? (
// // //                 myCourses.map((course, index) =>
// // //                   renderMyCourseCard(course, index)
// // //                 )
// // //               ) : (
// // //                 <View style={styles.emptyContainer}>
// // //                   <View style={styles.emptyIconCircle}>
// // //                     <Icon
// // //                       name="auto-stories"
// // //                       size={40}
// // //                       color="#94A3B8"
// // //                     />
// // //                   </View>

// // //                   <Text style={styles.emptyTitle}>
// // //                     No Courses Added Yet
// // //                   </Text>

// // //                   <Text style={styles.emptySubtext}>
// // //                     Tap the floating button below to explore
// // //                     available subjects and add them to your
// // //                     tutor profile.
// // //                   </Text>
// // //                 </View>
// // //               )}
// // //             </ScrollView>

// // //             {/* FLOATING ADD BUTTON */}

// // //             <TouchableOpacity
// // //               style={styles.floatingBtn}
// // //               activeOpacity={0.85}
// // //               onPress={fetchAllCourses}
// // //               disabled={loadingCourses}
// // //             >
// // //               {loadingCourses ? (
// // //                 <ActivityIndicator color="#FFFFFF" />
// // //               ) : (
// // //                 <Icon
// // //                   name="add"
// // //                   size={28}
// // //                   color="#FFFFFF"
// // //                 />
// // //               )}
// // //             </TouchableOpacity>
// // //           </>
// // //         ) : (
// // //           <>
// // //             {/* AVAILABLE COURSES HEADER */}

// // //             <View style={styles.sectionHeader}>
// // //               <View>
// // //                 <Text style={styles.sectionTitle}>
// // //                   Available Courses
// // //                 </Text>

// // //                 <Text style={styles.sectionSubtitle}>
// // //                   Select a subject to enter your details
// // //                 </Text>
// // //               </View>

// // //               <TouchableOpacity
// // //                 style={styles.closeBtn}
// // //                 activeOpacity={0.7}
// // //                 onPress={() => setShowCourses(false)}
// // //               >
// // //                 <Icon
// // //                   name="close"
// // //                   size={20}
// // //                   color="#64748B"
// // //                 />
// // //               </TouchableOpacity>
// // //             </View>

// // //             {/* AVAILABLE COURSES */}

// // //             <ScrollView
// // //               showsVerticalScrollIndicator={false}
// // //               contentContainerStyle={styles.scrollList}
// // //             >
// // //               {availableCourses.length > 0 ? (
// // //                 availableCourses.map((course, index) => (
// // //                   <TouchableOpacity
// // //                     key={getCourseId(course) ?? index}
// // //                     style={styles.availableCard}
// // //                     activeOpacity={0.7}
// // //                     onPress={() => openGradeDialog(course)}
// // //                   >
// // //                     <View style={styles.availableLeft}>
// // //                       <View style={styles.availableIconBox}>
// // //                         <Icon
// // //                           name="add-task"
// // //                           size={20}
// // //                           color={PRIMARY}
// // //                         />
// // //                       </View>

// // //                       <View style={{ flex: 1 }}>
// // //                         <Text
// // //                           style={styles.availableName}
// // //                           numberOfLines={2}
// // //                         >
// // //                           {getCourseName(course)}
// // //                         </Text>

// // //                         {(course.adminSetMinHourlyRate != null ||
// // //                           course.admin_set_min_hourly_rate != null) && (
// // //                           <Text style={styles.availableRate}>
// // //                             Rs.{" "}
// // //                             {course.adminSetMinHourlyRate ??
// // //                               course.admin_set_min_hourly_rate}
// // //                             {" - "}
// // //                             {course.adminSetMaxHourlyRate ??
// // //                               course.admin_set_max_hourly_rate}
// // //                             {" / hour"}
// // //                           </Text>
// // //                         )}
// // //                       </View>
// // //                     </View>

// // //                     <Icon
// // //                       name="chevron-right"
// // //                       size={22}
// // //                       color="#94A3B8"
// // //                     />
// // //                   </TouchableOpacity>
// // //                 ))
// // //               ) : (
// // //                 <View style={styles.emptyContainer}>
// // //                   <View style={styles.emptyIconCircle}>
// // //                     <Icon
// // //                       name="check-circle-outline"
// // //                       size={40}
// // //                       color="#10B981"
// // //                     />
// // //                   </View>

// // //                   <Text style={styles.emptyTitle}>
// // //                     All Caught Up
// // //                   </Text>

// // //                   <Text style={styles.emptySubtext}>
// // //                     No additional courses are currently available.
// // //                   </Text>
// // //                 </View>
// // //               )}
// // //             </ScrollView>
// // //           </>
// // //         )}
// // //       </View>

// // //       {/* =====================================================
// // //           ADD COURSE MODAL
// // //       ====================================================== */}

// // //       <Modal
// // //         visible={gradeModalVisible}
// // //         transparent
// // //         animationType="fade"
// // //         onRequestClose={() => {
// // //           if (!saving) {
// // //             setGradeModalVisible(false);
// // //           }
// // //         }}
// // //       >
// // //         <View style={styles.modalOverlay}>
// // //           <View style={styles.modalCard}>
// // //             <ScrollView
// // //               showsVerticalScrollIndicator={false}
// // //               keyboardShouldPersistTaps="handled"
// // //             >
// // //               <View style={styles.modalHeader}>
// // //                 <Text style={styles.modalTitle}>
// // //                   Add Subject Details
// // //                 </Text>

// // //                 <Text
// // //                   style={styles.modalCourseName}
// // //                   numberOfLines={2}
// // //                 >
// // //                   {selectedCourse
// // //                     ? getCourseName(selectedCourse)
// // //                     : ""}
// // //                 </Text>
// // //               </View>

// // //               {/* GRADE */}

// // //               <View style={styles.inputGroup}>
// // //                 <Text style={styles.inputLabel}>
// // //                   Grade Achieved *
// // //                 </Text>

// // //                 <View style={styles.inputWrapper}>
// // //                   <Icon
// // //                     name="workspace-premium"
// // //                     size={20}
// // //                     color="#64748B"
// // //                     style={styles.inputIcon}
// // //                   />

// // //                   <TextInput
// // //                     style={styles.textInput}
// // //                     placeholder="e.g. A, B, C, D, F"
// // //                     placeholderTextColor="#94A3B8"
// // //                     value={grade}
// // //                     maxLength={1}
// // //                     autoCapitalize="characters"
// // //                     onChangeText={setGrade}
// // //                   />
// // //                 </View>
// // //               </View>

// // //               {/* INSTITUTE */}

// // //               <View style={styles.inputGroup}>
// // //                 <Text style={styles.inputLabel}>
// // //                   Institute *
// // //                 </Text>

// // //                 <View style={styles.inputWrapper}>
// // //                   <Icon
// // //                     name="account-balance"
// // //                     size={20}
// // //                     color="#64748B"
// // //                     style={styles.inputIcon}
// // //                   />

// // //                   <TextInput
// // //                     style={styles.textInput}
// // //                     placeholder="e.g. BIIT University"
// // //                     placeholderTextColor="#94A3B8"
// // //                     value={institute}
// // //                     maxLength={150}
// // //                     onChangeText={setInstitute}
// // //                     autoCapitalize="words"
// // //                   />
// // //                 </View>
// // //               </View>

// // //               {/* HOURLY RATE */}

// // //               <View style={styles.inputGroup}>
// // //                 <Text style={styles.inputLabel}>
// // //                   Hourly Rate (PKR) *
// // //                 </Text>

// // //                 <View style={styles.inputWrapper}>
// // //                   <Icon
// // //                     name="payments"
// // //                     size={20}
// // //                     color="#64748B"
// // //                     style={styles.inputIcon}
// // //                   />

// // //                   <TextInput
// // //                     style={styles.textInput}
// // //                     placeholder="e.g. 1500"
// // //                     placeholderTextColor="#94A3B8"
// // //                     keyboardType="decimal-pad"
// // //                     value={hourlyRate}
// // //                     onChangeText={setHourlyRate}
// // //                   />
// // //                 </View>

// // //                 {/* RATE RANGE LOADING */}

// // //                 {loadingRateRange ? (
// // //                   <View style={styles.rateRangeBox}>
// // //                     <ActivityIndicator
// // //                       size="small"
// // //                       color={PRIMARY}
// // //                     />

// // //                     <Text style={styles.rateRangeText}>
// // //                       Fetching minimum and maximum hourly rate...
// // //                     </Text>
// // //                   </View>
// // //                 ) : rateRangeError ? (
// // //                   /* RATE RANGE ERROR */

// // //                   <View style={styles.rateRangeErrorBox}>
// // //                     <Icon
// // //                       name="error-outline"
// // //                       size={17}
// // //                       color="#DC2626"
// // //                     />

// // //                     <View style={{ flex: 1 }}>
// // //                       <Text style={styles.rateRangeErrorText}>
// // //                         {rateRangeError}
// // //                       </Text>

// // //                       <TouchableOpacity
// // //                         activeOpacity={0.7}
// // //                         onPress={() => {
// // //                           const courseId = Number(
// // //                             getCourseId(selectedCourse)
// // //                           );

// // //                           if (
// // //                             Number.isInteger(courseId) &&
// // //                             courseId > 0
// // //                           ) {
// // //                             fetchCourseRateRange(courseId);
// // //                           }
// // //                         }}
// // //                         style={styles.retryRateButton}
// // //                       >
// // //                         <Text style={styles.retryRateButtonText}>
// // //                           Retry
// // //                         </Text>
// // //                       </TouchableOpacity>
// // //                     </View>
// // //                   </View>
// // //                 ) : minRate !== null && maxRate !== null ? (
// // //                   /* SUCCESSFULLY FETCHED RATE RANGE */

// // //                   <View style={styles.rateRangeBox}>
// // //                     <Icon
// // //                       name="info-outline"
// // //                       size={16}
// // //                       color="#64748B"
// // //                     />

// // //                     <Text style={styles.rateRangeText}>
// // //                       Allowed rate: Rs. {minRate.toLocaleString()} - Rs.{" "}
// // //                       {maxRate.toLocaleString()} / hour
// // //                     </Text>
// // //                   </View>
// // //                 ) : null}
// // //               </View>

// // //               {/* PREVIOUS TEACHER */}

// // //               <View style={styles.inputGroup}>
// // //                 <Text style={styles.inputLabel}>
// // //                   Previous Teacher *
// // //                 </Text>

// // //                 <View style={styles.inputWrapper}>
// // //                   <Icon
// // //                     name="person"
// // //                     size={20}
// // //                     color="#64748B"
// // //                     style={styles.inputIcon}
// // //                   />

// // //                   <TextInput
// // //                     style={styles.textInput}
// // //                     placeholder="e.g. Sir Munir"
// // //                     placeholderTextColor="#94A3B8"
// // //                     value={previousTeacher}
// // //                     maxLength={150}
// // //                     onChangeText={setPreviousTeacher}
// // //                     autoCapitalize="words"
// // //                   />
// // //                 </View>
// // //               </View>

// // //               {/* STUDY YEAR */}

// // //               <View style={styles.inputGroup}>
// // //                 <Text style={styles.inputLabel}>
// // //                   Study Year (Optional)
// // //                 </Text>

// // //                 <View style={styles.inputWrapper}>
// // //                   <Icon
// // //                     name="calendar-today"
// // //                     size={20}
// // //                     color="#64748B"
// // //                     style={styles.inputIcon}
// // //                   />

// // //                   <TextInput
// // //                     style={styles.textInput}
// // //                     placeholder="e.g. 2024"
// // //                     placeholderTextColor="#94A3B8"
// // //                     keyboardType="number-pad"
// // //                     value={studyYear}
// // //                     maxLength={4}
// // //                     onChangeText={setStudyYear}
// // //                   />
// // //                 </View>
// // //               </View>

// // //               {/* PROGRAMMING SUBJECT */}

// // //               <View style={styles.programmingBox}>
// // //                 {renderCheckbox(
// // //                   isProgrammingSubject,
// // //                   toggleProgrammingSubject,
// // //                   "Is this a Programming Subject?"
// // //                 )}

// // //                 <Text style={styles.programmingHelper}>
// // //                   Optional — check only if the course involves
// // //                   programming. Leave unchecked for theory subjects.
// // //                 </Text>
// // //               </View>

// // //               {/* CONDITIONAL PROGRAMMING DETAILS */}

// // //               {isProgrammingSubject && (
// // //                 <View style={styles.programmingDetails}>
// // //                   <View style={styles.inputGroup}>
// // //                     <Text style={styles.inputLabel}>
// // //                       Programming Language *
// // //                     </Text>

// // //                     <View style={styles.inputWrapper}>
// // //                       <Icon
// // //                         name="code"
// // //                         size={20}
// // //                         color="#64748B"
// // //                         style={styles.inputIcon}
// // //                       />

// // //                       <TextInput
// // //                         style={styles.textInput}
// // //                         placeholder="e.g. Java, C++, Python"
// // //                         placeholderTextColor="#94A3B8"
// // //                         value={programmingLanguage}
// // //                         maxLength={100}
// // //                         onChangeText={setProgrammingLanguage}
// // //                         autoCapitalize="words"
// // //                       />
// // //                     </View>

// // //                     <Text style={styles.helperText}>
// // //                       Enter the exact language name available in the system.
// // //                     </Text>
// // //                   </View>

// // //                   <View style={styles.labBox}>
// // //                     <Text style={styles.labTitle}>
// // //                       Programming Lab (Optional)
// // //                     </Text>

// // //                     {renderCheckbox(
// // //                       labCompleted,
// // //                       toggleLabCompleted,
// // //                       "I have completed / attended the lab"
// // //                     )}

// // //                     <Text style={styles.programmingHelper}>
// // //                       Optional — check only if you have completed or
// // //                       attended the practical lab. Leave unchecked if
// // //                       you did not complete it.
// // //                     </Text>
// // //                   </View>
// // //                 </View>
// // //               )}

// // //               {/* BUTTONS */}

// // //               <View style={styles.modalButtons}>
// // //                 <TouchableOpacity
// // //                   style={[
// // //                     styles.cancelBtn,
// // //                     saving && styles.disabledButton,
// // //                   ]}
// // //                   activeOpacity={0.7}
// // //                   disabled={saving}
// // //                   onPress={() => setGradeModalVisible(false)}
// // //                 >
// // //                   <Text style={styles.cancelText}>
// // //                     Cancel
// // //                   </Text>
// // //                 </TouchableOpacity>

// // //                 <TouchableOpacity
// // //                   style={[
// // //                     styles.saveBtn,
// // //                     (
// // //                       saving ||
// // //                       loadingRateRange ||
// // //                       !!rateRangeError ||
// // //                       minRate === null ||
// // //                       maxRate === null
// // //                     ) && styles.disabledButton,
// // //                   ]}
// // //                   activeOpacity={0.8}
// // //                   disabled={
// // //                     saving ||
// // //                     loadingRateRange ||
// // //                     !!rateRangeError ||
// // //                     minRate === null ||
// // //                     maxRate === null
// // //                   }
// // //                   onPress={addCourse}
// // //                 >
// // //                   {saving ? (
// // //                     <ActivityIndicator color="#FFFFFF" />
// // //                   ) : (
// // //                     <Text style={styles.saveText}>
// // //                       Save Course
// // //                     </Text>
// // //                   )}
// // //                 </TouchableOpacity>
// // //               </View>
// // //             </ScrollView>
// // //           </View>
// // //         </View>
// // //       </Modal>

// // //       {/* BOTTOM NAVIGATION */}

// // //       <View style={styles.bottomNav}>
// // //         <TouchableOpacity
// // //           style={styles.navItem}
// // //           activeOpacity={0.7}
// // //           onPress={() => navigation.navigate("TutorHome")}
// // //         >
// // //           <Icon
// // //             name="calendar-month"
// // //             size={22}
// // //             color="#94A3B8"
// // //           />

// // //           <Text style={styles.inactiveTab}>
// // //             Schedule
// // //           </Text>
// // //         </TouchableOpacity>

// // //         <TouchableOpacity
// // //           style={styles.navItem}
// // //           activeOpacity={0.7}
// // //           onPress={() =>
// // //             navigation.navigate("TutorStudentRequest")
// // //           }
// // //         >
// // //           <Icon
// // //             name="description"
// // //             size={22}
// // //             color="#94A3B8"
// // //           />

// // //           <Text style={styles.inactiveTab}>
// // //             Request
// // //           </Text>
// // //         </TouchableOpacity>

// // //         <TouchableOpacity
// // //           style={styles.navItem}
// // //           activeOpacity={0.7}
// // //           onPress={() =>
// // //             navigation.navigate("TutorTodayClasses")
// // //           }
// // //         >
// // //           <Icon
// // //             name="school"
// // //             size={22}
// // //             color="#94A3B8"
// // //           />

// // //           <Text style={styles.inactiveTab}>
// // //             Today
// // //           </Text>
// // //         </TouchableOpacity>

// // //         <TouchableOpacity
// // //           style={styles.navItem}
// // //           activeOpacity={0.7}
// // //         >
// // //           <Icon
// // //             name="add-box"
// // //             size={22}
// // //             color={PRIMARY}
// // //           />

// // //           <Text style={styles.activeTab}>
// // //             Add
// // //           </Text>
// // //         </TouchableOpacity>
// // //       </View>
// // //     </SafeAreaView>
// // //   );
// // // };

// // // export default TutorAddSubject;

// // // // =============================================================
// // // // STYLES
// // // // =============================================================

// // // const styles = StyleSheet.create({
// // //   container: {
// // //     flex: 1,
// // //     backgroundColor: "#F8FAFC",
// // //   },

// // //   // HEADER

// // //   header: {
// // //     height: 60,
// // //     backgroundColor: "#FFFFFF",
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     justifyContent: "space-between",
// // //     paddingHorizontal: 16,
// // //     borderBottomWidth: 1,
// // //     borderBottomColor: "#F1F5F9",
// // //     ...Platform.select({
// // //       ios: {
// // //         shadowColor: "#0F172A",
// // //         shadowOffset: { width: 0, height: 2 },
// // //         shadowOpacity: 0.04,
// // //         shadowRadius: 8,
// // //       },
// // //       android: {
// // //         elevation: 2,
// // //       },
// // //     }),
// // //   },

// // //   iconBtn: {
// // //     width: 40,
// // //     height: 40,
// // //     borderRadius: 10,
// // //     backgroundColor: "#F1F5F9",
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //   },

// // //   headerCenter: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //   },

// // //   logoImage: {
// // //     width: 26,
// // //     height: 26,
// // //     marginRight: 8,
// // //   },

// // //   logoText: {
// // //     fontSize: 16,
// // //     fontWeight: "700",
// // //     color: PRIMARY,
// // //     letterSpacing: -0.3,
// // //   },

// // //   // CONTENT

// // //   content: {
// // //     flex: 1,
// // //     paddingHorizontal: 16,
// // //     paddingTop: 16,
// // //   },

// // //   sectionHeader: {
// // //     flexDirection: "row",
// // //     justifyContent: "space-between",
// // //     alignItems: "center",
// // //     marginBottom: 16,
// // //   },

// // //   sectionTitle: {
// // //     fontSize: 18,
// // //     fontWeight: "700",
// // //     color: "#0F172A",
// // //     letterSpacing: -0.3,
// // //   },

// // //   sectionSubtitle: {
// // //     fontSize: 12,
// // //     color: "#64748B",
// // //     marginTop: 2,
// // //   },

// // //   countBadge: {
// // //     backgroundColor: "#EEF2FF",
// // //     paddingHorizontal: 10,
// // //     paddingVertical: 4,
// // //     borderRadius: 12,
// // //   },

// // //   countBadgeText: {
// // //     fontSize: 12,
// // //     fontWeight: "700",
// // //     color: PRIMARY,
// // //   },

// // //   closeBtn: {
// // //     width: 36,
// // //     height: 36,
// // //     borderRadius: 18,
// // //     backgroundColor: "#F1F5F9",
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //   },

// // //   scrollList: {
// // //     paddingBottom: 100,
// // //   },

// // //   loadingContainer: {
// // //     paddingVertical: 50,
// // //     alignItems: "center",
// // //   },

// // //   loadingText: {
// // //     color: "#64748B",
// // //     marginTop: 10,
// // //     fontSize: 13,
// // //   },

// // //   // COURSE CARD

// // //   courseCard: {
// // //     backgroundColor: "#FFFFFF",
// // //     borderRadius: 16,
// // //     padding: 16,
// // //     marginBottom: 12,
// // //     borderWidth: 1,
// // //     borderColor: "#E2E8F0",
// // //     ...Platform.select({
// // //       ios: {
// // //         shadowColor: "#0F172A",
// // //         shadowOffset: { width: 0, height: 2 },
// // //         shadowOpacity: 0.03,
// // //         shadowRadius: 8,
// // //       },
// // //       android: {
// // //         elevation: 1,
// // //       },
// // //     }),
// // //   },

// // //   cardHeader: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //   },

// // //   courseIconBox: {
// // //     width: 42,
// // //     height: 42,
// // //     borderRadius: 12,
// // //     backgroundColor: "#EEF2FF",
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //     marginRight: 12,
// // //   },

// // //   courseInfo: {
// // //     flex: 1,
// // //   },

// // //   courseName: {
// // //     fontSize: 15,
// // //     fontWeight: "700",
// // //     color: "#0F172A",
// // //     marginBottom: 4,
// // //   },

// // //   courseIdText: {
// // //     fontSize: 11,
// // //     color: "#94A3B8",
// // //   },

// // //   gradeBadge: {
// // //     paddingHorizontal: 10,
// // //     paddingVertical: 6,
// // //     borderRadius: 8,
// // //     marginLeft: 8,
// // //   },

// // //   gradeText: {
// // //     fontSize: 12,
// // //     fontWeight: "700",
// // //   },

// // //   cardDivider: {
// // //     height: 1,
// // //     backgroundColor: "#E2E8F0",
// // //     marginVertical: 13,
// // //   },

// // //   cardSectionTitle: {
// // //     fontSize: 12,
// // //     fontWeight: "700",
// // //     color: "#334155",
// // //     marginBottom: 9,
// // //     textTransform: "uppercase",
// // //     letterSpacing: 0.4,
// // //   },

// // //   informationRow: {
// // //     flexDirection: "row",
// // //     alignItems: "flex-start",
// // //     marginBottom: 8,
// // //   },

// // //   informationLabel: {
// // //     fontSize: 12,
// // //     fontWeight: "600",
// // //     color: "#475569",
// // //     marginLeft: 6,
// // //     marginRight: 5,
// // //   },

// // //   informationValue: {
// // //     flex: 1,
// // //     fontSize: 12,
// // //     color: "#64748B",
// // //     lineHeight: 17,
// // //   },

// // //   verificationRow: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     marginBottom: 9,
// // //   },

// // //   verificationBadge: {
// // //     paddingHorizontal: 9,
// // //     paddingVertical: 4,
// // //     borderRadius: 7,
// // //     marginLeft: 5,
// // //   },

// // //   verificationText: {
// // //     fontSize: 11,
// // //     fontWeight: "700",
// // //     textTransform: "capitalize",
// // //   },

// // //   // AVAILABLE COURSE

// // //   availableCard: {
// // //     backgroundColor: "#FFFFFF",
// // //     borderRadius: 14,
// // //     padding: 16,
// // //     marginBottom: 10,
// // //     borderWidth: 1,
// // //     borderColor: "#E2E8F0",
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     justifyContent: "space-between",
// // //   },

// // //   availableLeft: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     flex: 1,
// // //     marginRight: 10,
// // //   },

// // //   availableIconBox: {
// // //     width: 36,
// // //     height: 36,
// // //     borderRadius: 10,
// // //     backgroundColor: "#EEF2FF",
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //     marginRight: 12,
// // //   },

// // //   availableName: {
// // //     fontSize: 14,
// // //     fontWeight: "600",
// // //     color: "#1E293B",
// // //     flex: 1,
// // //   },

// // //   availableRate: {
// // //     fontSize: 11,
// // //     color: "#64748B",
// // //     marginTop: 4,
// // //   },

// // //   // EMPTY

// // //   emptyContainer: {
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //     paddingVertical: 48,
// // //     paddingHorizontal: 24,
// // //   },

// // //   emptyIconCircle: {
// // //     width: 72,
// // //     height: 72,
// // //     borderRadius: 36,
// // //     backgroundColor: "#F1F5F9",
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //     marginBottom: 16,
// // //   },

// // //   emptyTitle: {
// // //     fontSize: 16,
// // //     fontWeight: "700",
// // //     color: "#0F172A",
// // //     marginBottom: 6,
// // //   },

// // //   emptySubtext: {
// // //     fontSize: 13,
// // //     color: "#64748B",
// // //     textAlign: "center",
// // //     lineHeight: 18,
// // //   },

// // //   // FLOATING BUTTON

// // //   floatingBtn: {
// // //     position: "absolute",
// // //     right: 20,
// // //     bottom: 80,
// // //     width: 56,
// // //     height: 56,
// // //     borderRadius: 28,
// // //     backgroundColor: PRIMARY,
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //     ...Platform.select({
// // //       ios: {
// // //         shadowColor: PRIMARY,
// // //         shadowOffset: { width: 0, height: 6 },
// // //         shadowOpacity: 0.35,
// // //         shadowRadius: 10,
// // //       },
// // //       android: {
// // //         elevation: 6,
// // //       },
// // //     }),
// // //   },

// // //   // MODAL

// // //   modalOverlay: {
// // //     flex: 1,
// // //     backgroundColor: "rgba(15, 23, 42, 0.6)",
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //     padding: 20,
// // //   },

// // //   modalCard: {
// // //     width: "100%",
// // //     maxHeight: "90%",
// // //     backgroundColor: "#FFFFFF",
// // //     borderRadius: 20,
// // //     padding: 24,
// // //     ...Platform.select({
// // //       ios: {
// // //         shadowColor: "#0F172A",
// // //         shadowOffset: { width: 0, height: 10 },
// // //         shadowOpacity: 0.15,
// // //         shadowRadius: 20,
// // //       },
// // //       android: {
// // //         elevation: 8,
// // //       },
// // //     }),
// // //   },

// // //   modalHeader: {
// // //     marginBottom: 20,
// // //   },

// // //   modalTitle: {
// // //     fontSize: 18,
// // //     fontWeight: "700",
// // //     color: "#0F172A",
// // //   },

// // //   modalCourseName: {
// // //     fontSize: 14,
// // //     color: PRIMARY,
// // //     fontWeight: "600",
// // //     marginTop: 4,
// // //   },

// // //   // INPUTS

// // //   inputGroup: {
// // //     marginBottom: 16,
// // //   },

// // //   inputLabel: {
// // //     fontSize: 12,
// // //     fontWeight: "600",
// // //     color: "#475569",
// // //     marginBottom: 6,
// // //     textTransform: "uppercase",
// // //     letterSpacing: 0.4,
// // //   },

// // //   inputWrapper: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     backgroundColor: "#F8FAFC",
// // //     borderWidth: 1,
// // //     borderColor: "#E2E8F0",
// // //     borderRadius: 12,
// // //     paddingHorizontal: 12,
// // //     minHeight: 48,
// // //   },

// // //   inputIcon: {
// // //     marginRight: 8,
// // //   },

// // //   textInput: {
// // //     flex: 1,
// // //     fontSize: 15,
// // //     color: "#0F172A",
// // //     fontWeight: "600",
// // //     paddingVertical: 10,
// // //   },

// // //   helperText: {
// // //     fontSize: 11,
// // //     color: "#94A3B8",
// // //     marginTop: 5,
// // //     lineHeight: 16,
// // //   },

// // //   // RATE RANGE

// // //   rateRangeBox: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     backgroundColor: "#F1F5F9",
// // //     borderRadius: 8,
// // //     paddingHorizontal: 10,
// // //     paddingVertical: 8,
// // //     marginTop: 7,
// // //   },

// // //   rateRangeText: {
// // //     fontSize: 11,
// // //     color: "#64748B",
// // //     marginLeft: 6,
// // //     fontWeight: "500",
// // //     flex: 1,
// // //   },

// // //   rateRangeErrorBox: {
// // //     flexDirection: "row",
// // //     alignItems: "flex-start",
// // //     backgroundColor: "#FEF2F2",
// // //     borderRadius: 8,
// // //     paddingHorizontal: 10,
// // //     paddingVertical: 9,
// // //     marginTop: 7,
// // //     borderWidth: 1,
// // //     borderColor: "#FECACA",
// // //   },

// // //   rateRangeErrorText: {
// // //     fontSize: 11,
// // //     color: "#B91C1C",
// // //     marginLeft: 6,
// // //     fontWeight: "500",
// // //     lineHeight: 16,
// // //   },

// // //   retryRateButton: {
// // //     alignSelf: "flex-start",
// // //     marginTop: 7,
// // //     marginLeft: 6,
// // //     paddingHorizontal: 12,
// // //     paddingVertical: 5,
// // //     borderRadius: 6,
// // //     backgroundColor: "#FEE2E2",
// // //   },

// // //   retryRateButtonText: {
// // //     fontSize: 11,
// // //     fontWeight: "700",
// // //     color: "#B91C1C",
// // //   },

// // //   // PROGRAMMING

// // //   programmingBox: {
// // //     backgroundColor: "#F8FAFC",
// // //     borderWidth: 1,
// // //     borderColor: "#E2E8F0",
// // //     borderRadius: 12,
// // //     padding: 12,
// // //     marginBottom: 16,
// // //   },

// // //   programmingDetails: {
// // //     backgroundColor: "#F8FAFC",
// // //     borderRadius: 12,
// // //     padding: 12,
// // //     marginBottom: 12,
// // //     borderWidth: 1,
// // //     borderColor: "#DCEAE7",
// // //   },

// // //   checkboxRow: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     minHeight: 36,
// // //   },

// // //   checkboxText: {
// // //     fontSize: 13,
// // //     fontWeight: "600",
// // //     color: "#334155",
// // //     marginLeft: 9,
// // //     flex: 1,
// // //   },

// // //   programmingHelper: {
// // //     fontSize: 11,
// // //     color: "#94A3B8",
// // //     marginLeft: 34,
// // //     marginTop: 3,
// // //     lineHeight: 16,
// // //   },

// // //   labBox: {
// // //     backgroundColor: "#FFFFFF",
// // //     borderRadius: 10,
// // //     padding: 10,
// // //     borderWidth: 1,
// // //     borderColor: "#E2E8F0",
// // //   },

// // //   labTitle: {
// // //     fontSize: 12,
// // //     fontWeight: "700",
// // //     color: "#475569",
// // //     marginBottom: 6,
// // //     textTransform: "uppercase",
// // //   },

// // //   // MODAL BUTTONS

// // //   modalButtons: {
// // //     flexDirection: "row",
// // //     marginTop: 8,
// // //     marginBottom: 5,
// // //   },

// // //   cancelBtn: {
// // //     flex: 1,
// // //     height: 48,
// // //     borderRadius: 12,
// // //     backgroundColor: "#F1F5F9",
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //     marginRight: 6,
// // //   },

// // //   saveBtn: {
// // //     flex: 1,
// // //     height: 48,
// // //     borderRadius: 12,
// // //     backgroundColor: PRIMARY,
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //     marginLeft: 6,
// // //   },

// // //   disabledButton: {
// // //     opacity: 0.6,
// // //   },

// // //   cancelText: {
// // //     fontSize: 14,
// // //     fontWeight: "600",
// // //     color: "#64748B",
// // //   },

// // //   saveText: {
// // //     fontSize: 14,
// // //     fontWeight: "700",
// // //     color: "#FFFFFF",
// // //   },

// // //   // BOTTOM NAVIGATION

// // //   bottomNav: {
// // //     flexDirection: "row",
// // //     height: 60,
// // //     backgroundColor: "#FFFFFF",
// // //     borderTopWidth: 1,
// // //     borderTopColor: "#F1F5F9",
// // //     position: "absolute",
// // //     bottom: 0,
// // //     left: 0,
// // //     right: 0,
// // //   },

// // //   navItem: {
// // //     flex: 1,
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //   },

// // //   inactiveTab: {
// // //     fontSize: 11,
// // //     fontWeight: "500",
// // //     color: "#94A3B8",
// // //     marginTop: 2,
// // //   },

// // //   activeTab: {
// // //     fontSize: 11,
// // //     fontWeight: "700",
// // //     color: PRIMARY,
// // //     marginTop: 2,
// // //   },
// // // });


































































































// // // // import React, { useEffect, useState } from "react";
// // // // import {
// // // //   View,
// // // //   Text,
// // // //   StyleSheet,
// // // //   SafeAreaView,
// // // //   TouchableOpacity,
// // // //   Image,
// // // //   ScrollView,
// // // //   Alert,
// // // //   Modal,
// // // //   TextInput,
// // // //   StatusBar,
// // // //   Platform,
// // // //   ActivityIndicator,
// // // // } from "react-native";

// // // // import Icon from "react-native-vector-icons/MaterialIcons";
// // // // import AsyncStorage from "@react-native-async-storage/async-storage";
// // // // import colors from "../utils/colors";
// // // // import { BASE_URL } from "../../config/api";

// // // // const PRIMARY = colors.primary || "#1E8E7E";

// // // // const TutorAddSubject = ({ navigation }) => {
// // // //   // =========================================================
// // // //   // COURSES
// // // //   // =========================================================

// // // //   const [myCourses, setMyCourses] = useState([]);
// // // //   const [totalCourses, setTotalCourses] = useState(0);
// // // //   const [availableCourses, setAvailableCourses] = useState([]);
// // // //   const [showCourses, setShowCourses] = useState(false);

// // // //   // =========================================================
// // // //   // MODAL
// // // //   // =========================================================

// // // //   const [gradeModalVisible, setGradeModalVisible] = useState(false);
// // // //   const [selectedCourse, setSelectedCourse] = useState(null);

// // // //   // =========================================================
// // // //   // COURSE DETAILS
// // // //   // =========================================================

// // // //   const [grade, setGrade] = useState("");
// // // //   const [institute, setInstitute] = useState("");
// // // //   const [hourlyRate, setHourlyRate] = useState("");
// // // //   const [previousTeacher, setPreviousTeacher] = useState("");
// // // //   const [studyYear, setStudyYear] = useState("");

// // // //   // =========================================================
// // // //   // PROGRAMMING SUBJECT DETAILS
// // // //   // =========================================================

// // // //   const [isProgrammingSubject, setIsProgrammingSubject] =
// // // //     useState(false);

// // // //   const [programmingLanguage, setProgrammingLanguage] =
// // // //     useState("");

// // // //   const [labCompleted, setLabCompleted] = useState(false);

// // // //   // =========================================================
// // // //   // ADMIN HOURLY RATE
// // // //   // =========================================================

// // // //   const [minRate, setMinRate] = useState(null);
// // // //   const [maxRate, setMaxRate] = useState(null);

// // // //   const [loadingRateRange, setLoadingRateRange] = useState(false);
// // // //   const [rateRangeError, setRateRangeError] = useState("");

// // // //   // =========================================================
// // // //   // LOADING
// // // //   // =========================================================

// // // //   const [saving, setSaving] = useState(false);
// // // //   const [loadingCourses, setLoadingCourses] = useState(false);
// // // //   const [loadingMyCourses, setLoadingMyCourses] = useState(false);

// // // //   useEffect(() => {
// // // //     fetchMyCourses();
// // // //   }, []);

// // // //   // =========================================================
// // // //   // HELPERS
// // // //   // =========================================================

// // // //   const getCourseId = (course) => {
// // // //     return (
// // // //       course?.course_id ??
// // // //       course?.courseId ??
// // // //       course?.id
// // // //     );
// // // //   };

// // // //   const getCourseName = (course) => {
// // // //     return (
// // // //       course?.course_name ||
// // // //       course?.courseTitle ||
// // // //       course?.course_title ||
// // // //       "Course"
// // // //     );
// // // //   };

// // // //   const getResponseData = async (response) => {
// // // //     const text = await response.text();

// // // //     if (!text) return {};

// // // //     try {
// // // //       return JSON.parse(text);
// // // //     } catch {
// // // //       return { message: text };
// // // //     }
// // // //   };

// // // //   const getValue = (value, fallback = "Not available") => {
// // // //     if (value === null || value === undefined || value === "") {
// // // //       return fallback;
// // // //     }

// // // //     return String(value);
// // // //   };

// // // //   const getGradeColor = (g) => {
// // // //     switch (String(g || "").toUpperCase()) {
// // // //       case "A":
// // // //         return "#10B981";
// // // //       case "B":
// // // //         return "#3B82F6";
// // // //       case "C":
// // // //         return "#F59E0B";
// // // //       case "D":
// // // //         return "#EF4444";
// // // //       case "F":
// // // //         return "#DC2626";
// // // //       default:
// // // //         return "#64748B";
// // // //     }
// // // //   };

// // // //   const getVerificationColor = (status) => {
// // // //     switch (String(status || "").toLowerCase()) {
// // // //       case "verified":
// // // //       case "approved":
// // // //         return "#10B981";

// // // //       case "rejected":
// // // //       case "failed":
// // // //         return "#EF4444";

// // // //       case "pending":
// // // //         return "#F59E0B";

// // // //       default:
// // // //         return "#64748B";
// // // //     }
// // // //   };

// // // //   const formatDate = (dateValue) => {
// // // //     if (!dateValue) return "Not available";

// // // //     const date = new Date(dateValue);

// // // //     if (Number.isNaN(date.getTime())) {
// // // //       return String(dateValue);
// // // //     }

// // // //     return date.toLocaleDateString();
// // // //   };

// // // //   // =========================================================
// // // //   // RESET FORM
// // // //   // =========================================================

// // // //   const resetForm = () => {
// // // //     setSelectedCourse(null);

// // // //     setGrade("");
// // // //     setInstitute("");
// // // //     setHourlyRate("");

// // // //     setPreviousTeacher("");
// // // //     setStudyYear("");

// // // //     setIsProgrammingSubject(false);
// // // //     setProgrammingLanguage("");
// // // //     setLabCompleted(false);

// // // //     setMinRate(null);
// // // //     setMaxRate(null);

// // // //     setLoadingRateRange(false);
// // // //     setRateRangeError("");
// // // //   };

// // // //   // =========================================================
// // // //   // GET MY COURSES
// // // //   // =========================================================

// // // //   const fetchMyCourses = async () => {
// // // //     try {
// // // //       setLoadingMyCourses(true);

// // // //       const token = await AsyncStorage.getItem("token");

// // // //       if (!token) {
// // // //         Alert.alert(
// // // //           "Session Expired",
// // // //           "Please login again."
// // // //         );
// // // //         return;
// // // //       }

// // // //       const res = await fetch(
// // // //         `${BASE_URL}/Tutor/my-courses`,
// // // //         {
// // // //           method: "GET",
// // // //           headers: {
// // // //             Authorization: `Bearer ${token}`,
// // // //             Accept: "application/json",
// // // //           },
// // // //         }
// // // //       );

// // // //       const data = await getResponseData(res);

// // // //       console.log("My Courses API Response:", data);

// // // //       if (res.ok) {
// // // //         const courses = Array.isArray(data.courses)
// // // //           ? data.courses
// // // //           : [];

// // // //         setMyCourses(courses);

// // // //         setTotalCourses(
// // // //           data.total_courses ?? courses.length
// // // //         );
// // // //       } else {
// // // //         console.log("My Courses Error:", data);

// // // //         Alert.alert(
// // // //           "Error",
// // // //           data.message || "Unable to load your courses."
// // // //         );
// // // //       }
// // // //     } catch (error) {
// // // //       console.log("Fetch My Courses Error:", error);

// // // //       Alert.alert(
// // // //         "Connection Error",
// // // //         "Unable to load your courses. Please try again."
// // // //       );
// // // //     } finally {
// // // //       setLoadingMyCourses(false);
// // // //     }
// // // //   };

// // // //   // =========================================================
// // // //   // GET ALL AVAILABLE COURSES
// // // //   // =========================================================

// // // //   const fetchAllCourses = async () => {
// // // //     try {
// // // //       setLoadingCourses(true);

// // // //       const token = await AsyncStorage.getItem("token");

// // // //       if (!token) {
// // // //         Alert.alert(
// // // //           "Session Expired",
// // // //           "Please login again."
// // // //         );
// // // //         return;
// // // //       }

// // // //       const res = await fetch(
// // // //         `${BASE_URL}/Tutor/all-courses`,
// // // //         {
// // // //           method: "GET",
// // // //           headers: {
// // // //             Authorization: `Bearer ${token}`,
// // // //             Accept: "application/json",
// // // //           },
// // // //         }
// // // //       );

// // // //       const data = await getResponseData(res);

// // // //       if (res.ok) {
// // // //         setAvailableCourses(
// // // //           Array.isArray(data)
// // // //             ? data
// // // //             : Array.isArray(data.courses)
// // // //             ? data.courses
// // // //             : []
// // // //         );

// // // //         setShowCourses(true);
// // // //       } else {
// // // //         console.log("All Courses Error:", data);

// // // //         Alert.alert(
// // // //           "Error",
// // // //           data.message || "Unable to load available courses."
// // // //         );
// // // //       }
// // // //     } catch (error) {
// // // //       console.log("Fetch All Courses Error:", error);

// // // //       Alert.alert(
// // // //         "Error",
// // // //         "Unable to connect to the server."
// // // //       );
// // // //     } finally {
// // // //       setLoadingCourses(false);
// // // //     }
// // // //   };

// // // //   // =========================================================
// // // //   // GET COURSE MINIMUM AND MAXIMUM HOURLY RATE
// // // //   // NEW BACKEND API
// // // //   // GET: /Tutor/course-rate-range/{courseId}
// // // //   // =========================================================

// // // //   const fetchCourseRateRange = async (courseId) => {
// // // //     try {
// // // //       setLoadingRateRange(true);
// // // //       setRateRangeError("");

// // // //       setMinRate(null);
// // // //       setMaxRate(null);

// // // //       const token = await AsyncStorage.getItem("token");

// // // //       if (!token) {
// // // //         setRateRangeError(
// // // //           "Your session has expired. Please login again."
// // // //         );

// // // //         Alert.alert(
// // // //           "Session Expired",
// // // //           "Please login again."
// // // //         );

// // // //         return false;
// // // //       }

// // // //       const res = await fetch(
// // // //         `${BASE_URL}/Tutor/course-rate-range/${courseId}`,
// // // //         {
// // // //           method: "GET",
// // // //           headers: {
// // // //             Authorization: `Bearer ${token}`,
// // // //             Accept: "application/json",
// // // //           },
// // // //         }
// // // //       );

// // // //       const data = await getResponseData(res);

// // // //       console.log(
// // // //         "Course Rate Range API Response:",
// // // //         data
// // // //       );

// // // //       if (!res.ok) {
// // // //         setRateRangeError(
// // // //           data.message ||
// // // //             "Unable to fetch the hourly rate range."
// // // //         );

// // // //         return false;
// // // //       }

// // // //       // BACKEND RESPONSE:
// // // //       //
// // // //       // {
// // // //       //   message: "Course rate range fetched successfully.",
// // // //       //   course_id: 1,
// // // //       //   course_title: "Programming Fundamentals",
// // // //       //   min_hourly_rate: 500,
// // // //       //   max_hourly_rate: 2500
// // // //       // }

// // // //       const minimum = Number(data.min_hourly_rate);
// // // //       const maximum = Number(data.max_hourly_rate);

// // // //       // VALIDATE API RESPONSE

// // // //       if (
// // // //         data.min_hourly_rate === null ||
// // // //         data.min_hourly_rate === undefined ||
// // // //         data.max_hourly_rate === null ||
// // // //         data.max_hourly_rate === undefined ||
// // // //         !Number.isFinite(minimum) ||
// // // //         !Number.isFinite(maximum) ||
// // // //         minimum < 0 ||
// // // //         maximum < minimum
// // // //       ) {
// // // //         setRateRangeError(
// // // //           "The administrator has not configured a valid rate range for this course."
// // // //         );

// // // //         return false;
// // // //       }

// // // //       // SAVE ADMIN RATE RANGE

// // // //       setMinRate(minimum);
// // // //       setMaxRate(maximum);

// // // //       console.log("Minimum Hourly Rate:", minimum);
// // // //       console.log("Maximum Hourly Rate:", maximum);

// // // //       return true;

// // // //     } catch (error) {
// // // //       console.log(
// // // //         "Fetch Course Rate Range Error:",
// // // //         error
// // // //       );

// // // //       setRateRangeError(
// // // //         "Unable to connect to the server while fetching the course rate range."
// // // //       );

// // // //       return false;

// // // //     } finally {
// // // //       setLoadingRateRange(false);
// // // //     }
// // // //   };

// // // //   // =========================================================
// // // //   // OPEN COURSE DETAILS MODAL
// // // //   // FETCH RATE RANGE WHEN COURSE IS SELECTED
// // // //   // =========================================================

// // // //   const openGradeDialog = async (course) => {
// // // //     resetForm();

// // // //     setSelectedCourse(course);

// // // //     setGradeModalVisible(true);

// // // //     const courseId = Number(getCourseId(course));

// // // //     if (!Number.isInteger(courseId) || courseId <= 0) {
// // // //       setRateRangeError(
// // // //         "Invalid course ID. Please select the course again."
// // // //       );

// // // //       return;
// // // //     }

// // // //     // FETCH ADMIN MINIMUM / MAXIMUM RATE

// // // //     await fetchCourseRateRange(courseId);
// // // //   };

// // // //   // =========================================================
// // // //   // CHECKBOXES
// // // //   // =========================================================

// // // //   const toggleProgrammingSubject = () => {
// // // //     const newValue = !isProgrammingSubject;

// // // //     setIsProgrammingSubject(newValue);

// // // //     if (!newValue) {
// // // //       setProgrammingLanguage("");
// // // //       setLabCompleted(false);
// // // //     }
// // // //   };

// // // //   const toggleLabCompleted = () => {
// // // //     setLabCompleted((previous) => !previous);
// // // //   };

// // // //   const renderCheckbox = (checked, onPress, label) => (
// // // //     <TouchableOpacity
// // // //       style={styles.checkboxRow}
// // // //       activeOpacity={0.7}
// // // //       onPress={onPress}
// // // //     >
// // // //       <Icon
// // // //         name={
// // // //           checked
// // // //             ? "check-box"
// // // //             : "check-box-outline-blank"
// // // //         }
// // // //         size={25}
// // // //         color={checked ? PRIMARY : "#94A3B8"}
// // // //       />

// // // //       <Text style={styles.checkboxText}>
// // // //         {label}
// // // //       </Text>
// // // //     </TouchableOpacity>
// // // //   );

// // // //   // =========================================================
// // // //   // ADD COURSE
// // // //   // =========================================================

// // // //   const addCourse = async () => {
// // // //     if (saving) return;

// // // //     if (!selectedCourse) {
// // // //       Alert.alert(
// // // //         "Error",
// // // //         "Please select a course."
// // // //       );

// // // //       return;
// // // //     }

// // // //     // COURSE ID

// // // //     const courseId = Number(getCourseId(selectedCourse));

// // // //     if (!Number.isInteger(courseId) || courseId <= 0) {
// // // //       Alert.alert(
// // // //         "Invalid Course",
// // // //         "Please select a valid course."
// // // //       );

// // // //       return;
// // // //     }

// // // //     // GRADE

// // // //     const enteredGrade = grade.trim().toUpperCase();

// // // //     if (!["A", "B", "C", "D", "F"].includes(enteredGrade)) {
// // // //       Alert.alert(
// // // //         "Invalid Grade",
// // // //         "Please enter A, B, C, D or F."
// // // //       );

// // // //       return;
// // // //     }

// // // //     // INSTITUTE

// // // //     const enteredInstitute = institute.trim();

// // // //     if (!enteredInstitute) {
// // // //       Alert.alert(
// // // //         "Institute Required",
// // // //         "Please enter your institute."
// // // //       );

// // // //       return;
// // // //     }

// // // //     if (enteredInstitute.length > 150) {
// // // //       Alert.alert(
// // // //         "Invalid Institute",
// // // //         "Institute name cannot exceed 150 characters."
// // // //       );

// // // //       return;
// // // //     }

// // // //     // =====================================================
// // // //     // ADMIN RATE RANGE MUST BE FETCHED BEFORE ADDING COURSE
// // // //     // =====================================================

// // // //     if (loadingRateRange) {
// // // //       Alert.alert(
// // // //         "Please Wait",
// // // //         "Course hourly rate range is still loading."
// // // //       );

// // // //       return;
// // // //     }

// // // //     if (
// // // //       rateRangeError ||
// // // //       minRate === null ||
// // // //       maxRate === null ||
// // // //       !Number.isFinite(minRate) ||
// // // //       !Number.isFinite(maxRate)
// // // //     ) {
// // // //       Alert.alert(
// // // //         "Rate Range Not Available",
// // // //         "Please load the course's minimum and maximum hourly rate before saving."
// // // //       );

// // // //       return;
// // // //     }

// // // //     // =====================================================
// // // //     // HOURLY RATE
// // // //     // =====================================================

// // // //     const rate = Number(hourlyRate);

// // // //     if (!Number.isFinite(rate) || rate <= 0) {
// // // //       Alert.alert(
// // // //         "Invalid Hourly Rate",
// // // //         "Please enter a valid hourly rate."
// // // //       );

// // // //       return;
// // // //     }

// // // //     // =====================================================
// // // //     // CHECK ADMIN MINIMUM / MAXIMUM RATE
// // // //     // =====================================================

// // // //     if (rate < minRate || rate > maxRate) {
// // // //       Alert.alert(
// // // //         "Invalid Hourly Rate",
// // // //         `You can set hourly rate between Rs. ${minRate} and Rs. ${maxRate}.`
// // // //       );

// // // //       return;
// // // //     }

// // // //     // PREVIOUS TEACHER

// // // //     const enteredPreviousTeacher = previousTeacher.trim();

// // // //     if (!enteredPreviousTeacher) {
// // // //       Alert.alert(
// // // //         "Previous Teacher Required",
// // // //         "Please enter the name of your previous teacher."
// // // //       );

// // // //       return;
// // // //     }

// // // //     if (enteredPreviousTeacher.length > 150) {
// // // //       Alert.alert(
// // // //         "Invalid Teacher Name",
// // // //         "Teacher name cannot exceed 150 characters."
// // // //       );

// // // //       return;
// // // //     }

// // // //     // STUDY YEAR

// // // //     let enteredStudyYear = null;

// // // //     if (studyYear.trim() !== "") {
// // // //       const year = Number(studyYear);

// // // //       if (
// // // //         !Number.isInteger(year) ||
// // // //         year < 1900 ||
// // // //         year > new Date().getFullYear()
// // // //       ) {
// // // //         Alert.alert(
// // // //           "Invalid Study Year",
// // // //           "Please enter a valid study year."
// // // //         );

// // // //         return;
// // // //       }

// // // //       enteredStudyYear = year;
// // // //     }

// // // //     // PROGRAMMING SUBJECT

// // // //     let enteredProgrammingLanguage = null;
// // // //     let enteredLabCompleted = null;

// // // //     if (isProgrammingSubject) {
// // // //       enteredProgrammingLanguage = programmingLanguage.trim();

// // // //       if (!enteredProgrammingLanguage) {
// // // //         Alert.alert(
// // // //           "Programming Language Required",
// // // //           "Please enter the programming language."
// // // //         );

// // // //         return;
// // // //       }

// // // //       if (enteredProgrammingLanguage.length > 100) {
// // // //         Alert.alert(
// // // //           "Invalid Programming Language",
// // // //           "Programming language cannot exceed 100 characters."
// // // //         );

// // // //         return;
// // // //       }

// // // //       enteredLabCompleted = labCompleted;
// // // //     }

// // // //     // =====================================================
// // // //     // API REQUEST
// // // //     // POST: /Tutor/add-courses
// // // //     // =====================================================

// // // //     try {
// // // //       setSaving(true);

// // // //       const token = await AsyncStorage.getItem("token");

// // // //       if (!token) {
// // // //         Alert.alert(
// // // //           "Session Expired",
// // // //           "Please login again."
// // // //         );

// // // //         return;
// // // //       }

// // // //       const requestBody = {
// // // //         courses: [
// // // //           {
// // // //             courseId: courseId,
// // // //             grade: enteredGrade,
// // // //             institute: enteredInstitute,
// // // //             hourlyRate: rate,
// // // //             previousTeacher: enteredPreviousTeacher,
// // // //             studyYear: enteredStudyYear,
// // // //             isProgrammingSubject: isProgrammingSubject,
// // // //             programmingLanguage: enteredProgrammingLanguage,
// // // //             labCompleted: enteredLabCompleted,
// // // //           },
// // // //         ],
// // // //       };

// // // //       console.log(
// // // //         "Add Course Request:",
// // // //         JSON.stringify(requestBody, null, 2)
// // // //       );

// // // //       const res = await fetch(
// // // //         `${BASE_URL}/Tutor/add-courses`,
// // // //         {
// // // //           method: "POST",
// // // //           headers: {
// // // //             "Content-Type": "application/json",
// // // //             Authorization: `Bearer ${token}`,
// // // //             Accept: "application/json",
// // // //           },
// // // //           body: JSON.stringify(requestBody),
// // // //         }
// // // //       );

// // // //       const data = await getResponseData(res);

// // // //       console.log(
// // // //         "Add Course Response:",
// // // //         data
// // // //       );

// // // //       if (res.ok) {
// // // //         const courseName = getCourseName(selectedCourse);

// // // //         setGradeModalVisible(false);
// // // //         setShowCourses(false);

// // // //         resetForm();

// // // //         await fetchMyCourses();

// // // //         Alert.alert(
// // // //           "Success",
// // // //           `${courseName} added successfully.\n\nAdded: ${
// // // //             data.added ?? 1
// // // //           }\nSkipped: ${data.skipped ?? 0}`
// // // //         );

// // // //       } else {
// // // //         if (
// // // //           data?.minRate !== undefined &&
// // // //           data?.maxRate !== undefined
// // // //         ) {
// // // //           Alert.alert(
// // // //             "Invalid Hourly Rate",
// // // //             data.message ||
// // // //               `Allowed rate: Rs. ${data.minRate} - Rs. ${data.maxRate} / hour.`
// // // //           );

// // // //         } else {
// // // //           Alert.alert(
// // // //             "Error",
// // // //             data.message || "Unable to add course."
// // // //           );
// // // //         }
// // // //       }

// // // //     } catch (error) {
// // // //       console.log(
// // // //         "Add Course Error:",
// // // //         error
// // // //       );

// // // //       Alert.alert(
// // // //         "Error",
// // // //         "Something went wrong while adding the course."
// // // //       );

// // // //     } finally {
// // // //       setSaving(false);
// // // //     }
// // // //   };

// // // //   // =========================================================
// // // //   // RENDER COURSE INFORMATION ROW
// // // //   // =========================================================

// // // //   const renderDetailRow = (
// // // //     icon,
// // // //     label,
// // // //     value,
// // // //     valueColor = "#64748B"
// // // //   ) => (
// // // //     <View style={styles.informationRow}>
// // // //       <Icon
// // // //         name={icon}
// // // //         size={15}
// // // //         color="#64748B"
// // // //       />

// // // //       <Text style={styles.informationLabel}>
// // // //         {label}:
// // // //       </Text>

// // // //       <Text
// // // //         style={[
// // // //           styles.informationValue,
// // // //           { color: valueColor },
// // // //         ]}
// // // //       >
// // // //         {getValue(value)}
// // // //       </Text>
// // // //     </View>
// // // //   );

// // // //   // =========================================================
// // // //   // RENDER MY COURSE CARD
// // // //   // =========================================================

// // // //   const renderMyCourseCard = (course, index) => {
// // // //     const programming =
// // // //       course.is_programming_subject ??
// // // //       course.isProgrammingSubject ??
// // // //       false;

// // // //     const verificationStatus =
// // // //       course.grade_verification_status ??
// // // //       course.gradeVerificationStatus ??
// // // //       "Pending";

// // // //     const language =
// // // //       course.programming_language ??
// // // //       course.programmingLanguage;

// // // //     const labValue =
// // // //       course.lab_completed ??
// // // //       course.labCompleted;

// // // //     return (
// // // //       <View
// // // //         key={course.course_id ?? course.courseId ?? index}
// // // //         style={styles.courseCard}
// // // //       >
// // // //         {/* COURSE HEADER */}

// // // //         <View style={styles.cardHeader}>
// // // //           <View style={styles.courseIconBox}>
// // // //             <Icon
// // // //               name="menu-book"
// // // //               size={21}
// // // //               color={PRIMARY}
// // // //             />
// // // //           </View>

// // // //           <View style={styles.courseInfo}>
// // // //             <Text
// // // //               style={styles.courseName}
// // // //               numberOfLines={2}
// // // //             >
// // // //               {getCourseName(course)}
// // // //             </Text>

// // // //             <Text style={styles.courseIdText}>
// // // //               Course ID: {course.course_id ?? course.courseId}
// // // //             </Text>
// // // //           </View>

// // // //           <View
// // // //             style={[
// // // //               styles.gradeBadge,
// // // //               {
// // // //                 backgroundColor:
// // // //                   `${getGradeColor(course.grade)}15`,
// // // //               },
// // // //             ]}
// // // //           >
// // // //             <Text
// // // //               style={[
// // // //                 styles.gradeText,
// // // //                 { color: getGradeColor(course.grade) },
// // // //               ]}
// // // //             >
// // // //               Grade {getValue(course.grade, "-")}
// // // //             </Text>
// // // //           </View>
// // // //         </View>

// // // //         <View style={styles.cardDivider} />

// // // //         {/* BASIC COURSE INFORMATION */}

// // // //         <Text style={styles.cardSectionTitle}>
// // // //           Course Information
// // // //         </Text>

// // // //         {renderDetailRow(
// // // //           "account-balance",
// // // //           "Institute",
// // // //           course.institute
// // // //         )}

// // // //         {renderDetailRow(
// // // //           "payments",
// // // //           "Hourly Rate",
// // // //           `Rs. ${course.hourly_rate ?? course.hourlyRate ?? 0} / hour`,
// // // //           "#10B981"
// // // //         )}

// // // //         {/* PREVIOUS TEACHER */}

// // // //         <View style={styles.cardDivider} />

// // // //         <Text style={styles.cardSectionTitle}>
// // // //           Previous Teacher Information
// // // //         </Text>

// // // //         {renderDetailRow(
// // // //           "person",
// // // //           "Teacher",
// // // //           course.previous_teacher ??
// // // //             course.previousTeacher
// // // //         )}

// // // //         {renderDetailRow(
// // // //           "account-balance",
// // // //           "Teacher Institute",
// // // //           course.previous_teacher_institute ??
// // // //             course.previousTeacherInstitute
// // // //         )}

// // // //         {renderDetailRow(
// // // //           "calendar-today",
// // // //           "Study Year",
// // // //           course.study_year ??
// // // //             course.studyYear
// // // //         )}

// // // //         {renderDetailRow(
// // // //           "description",
// // // //           "Description",
// // // //           course.previous_teacher_description ??
// // // //             course.previousTeacherDescription
// // // //         )}

// // // //         {/* PROGRAMMING INFORMATION */}

// // // //         <View style={styles.cardDivider} />

// // // //         <Text style={styles.cardSectionTitle}>
// // // //           Programming Information
// // // //         </Text>

// // // //         {renderDetailRow(
// // // //           "code",
// // // //           "Programming Subject",
// // // //           programming ? "Yes" : "No",
// // // //           programming ? "#10B981" : "#64748B"
// // // //         )}

// // // //         {programming && (
// // // //           <>
// // // //             {renderDetailRow(
// // // //               "code",
// // // //               "Programming Language",
// // // //               language
// // // //             )}

// // // //             {renderDetailRow(
// // // //               "science",
// // // //               "Lab Completed",
// // // //               labValue === true
// // // //                 ? "Yes"
// // // //                 : labValue === false
// // // //                 ? "No"
// // // //                 : "Not available",
// // // //               labValue === true ? "#10B981" : "#F59E0B"
// // // //             )}
// // // //           </>
// // // //         )}

// // // //         {/* GRADE VERIFICATION */}

// // // //         <View style={styles.cardDivider} />

// // // //         <Text style={styles.cardSectionTitle}>
// // // //           Grade Verification
// // // //         </Text>

// // // //         <View style={styles.verificationRow}>
// // // //           <Icon
// // // //             name="verified-user"
// // // //             size={16}
// // // //             color={getVerificationColor(verificationStatus)}
// // // //           />

// // // //           <Text style={styles.informationLabel}>
// // // //             Status:
// // // //           </Text>

// // // //           <View
// // // //             style={[
// // // //               styles.verificationBadge,
// // // //               {
// // // //                 backgroundColor:
// // // //                   `${getVerificationColor(verificationStatus)}15`,
// // // //               },
// // // //             ]}
// // // //           >
// // // //             <Text
// // // //               style={[
// // // //                 styles.verificationText,
// // // //                 {
// // // //                   color: getVerificationColor(
// // // //                     verificationStatus
// // // //                   ),
// // // //                 },
// // // //               ]}
// // // //             >
// // // //               {verificationStatus}
// // // //             </Text>
// // // //           </View>
// // // //         </View>

// // // //         {renderDetailRow(
// // // //           "person",
// // // //           "Verified By",
// // // //           course.verified_by ?? course.verifiedBy
// // // //         )}

// // // //         {renderDetailRow(
// // // //           "event",
// // // //           "Verified Date",
// // // //           formatDate(
// // // //             course.verified_date ?? course.verifiedDate
// // // //           )
// // // //         )}

// // // //         {renderDetailRow(
// // // //           "comment",
// // // //           "Remarks",
// // // //           course.verification_remarks ??
// // // //             course.verificationRemarks
// // // //         )}
// // // //       </View>
// // // //     );
// // // //   };

// // // //   // =========================================================
// // // //   // MAIN UI
// // // //   // =========================================================

// // // //   return (
// // // //     <SafeAreaView style={styles.container}>
// // // //       <StatusBar
// // // //         backgroundColor="#FFFFFF"
// // // //         barStyle="dark-content"
// // // //       />

// // // //       {/* HEADER */}

// // // //       <View style={styles.header}>
// // // //         <TouchableOpacity
// // // //           style={styles.iconBtn}
// // // //           activeOpacity={0.7}
// // // //           onPress={() => navigation.navigate("TutorDrawer")}
// // // //         >
// // // //           <Icon
// // // //             name="menu"
// // // //             size={22}
// // // //             color={PRIMARY}
// // // //           />
// // // //         </TouchableOpacity>

// // // //         <View style={styles.headerCenter}>
// // // //           <Image
// // // //             source={require("../../../assets/images/logo.png")}
// // // //             style={styles.logoImage}
// // // //             resizeMode="contain"
// // // //           />

// // // //           <Text style={styles.logoText}>
// // // //             House of Tutor
// // // //           </Text>
// // // //         </View>

// // // //         <View style={{ width: 40 }} />
// // // //       </View>

// // // //       {/* MAIN CONTENT */}

// // // //       <View style={styles.content}>
// // // //         {!showCourses ? (
// // // //           <>
// // // //             {/* MY COURSES HEADER */}

// // // //             <View style={styles.sectionHeader}>
// // // //               <View>
// // // //                 <Text style={styles.sectionTitle}>
// // // //                   My Courses
// // // //                 </Text>

// // // //                 <Text style={styles.sectionSubtitle}>
// // // //                   Subjects you are currently offering
// // // //                 </Text>
// // // //               </View>

// // // //               <View style={styles.countBadge}>
// // // //                 <Text style={styles.countBadgeText}>
// // // //                   {totalCourses}
// // // //                 </Text>
// // // //               </View>
// // // //             </View>

// // // //             {/* MY COURSES LIST */}

// // // //             <ScrollView
// // // //               showsVerticalScrollIndicator={false}
// // // //               contentContainerStyle={styles.scrollList}
// // // //             >
// // // //               {loadingMyCourses ? (
// // // //                 <View style={styles.loadingContainer}>
// // // //                   <ActivityIndicator
// // // //                     size="large"
// // // //                     color={PRIMARY}
// // // //                   />

// // // //                   <Text style={styles.loadingText}>
// // // //                     Loading your courses...
// // // //                   </Text>
// // // //                 </View>
// // // //               ) : myCourses.length > 0 ? (
// // // //                 myCourses.map((course, index) =>
// // // //                   renderMyCourseCard(course, index)
// // // //                 )
// // // //               ) : (
// // // //                 <View style={styles.emptyContainer}>
// // // //                   <View style={styles.emptyIconCircle}>
// // // //                     <Icon
// // // //                       name="auto-stories"
// // // //                       size={40}
// // // //                       color="#94A3B8"
// // // //                     />
// // // //                   </View>

// // // //                   <Text style={styles.emptyTitle}>
// // // //                     No Courses Added Yet
// // // //                   </Text>

// // // //                   <Text style={styles.emptySubtext}>
// // // //                     Tap the floating button below to explore
// // // //                     available subjects and add them to your
// // // //                     tutor profile.
// // // //                   </Text>
// // // //                 </View>
// // // //               )}
// // // //             </ScrollView>

// // // //             {/* FLOATING ADD BUTTON */}

// // // //             <TouchableOpacity
// // // //               style={styles.floatingBtn}
// // // //               activeOpacity={0.85}
// // // //               onPress={fetchAllCourses}
// // // //               disabled={loadingCourses}
// // // //             >
// // // //               {loadingCourses ? (
// // // //                 <ActivityIndicator color="#FFFFFF" />
// // // //               ) : (
// // // //                 <Icon
// // // //                   name="add"
// // // //                   size={28}
// // // //                   color="#FFFFFF"
// // // //                 />
// // // //               )}
// // // //             </TouchableOpacity>
// // // //           </>
// // // //         ) : (
// // // //           <>
// // // //             {/* AVAILABLE COURSES HEADER */}

// // // //             <View style={styles.sectionHeader}>
// // // //               <View>
// // // //                 <Text style={styles.sectionTitle}>
// // // //                   Available Courses
// // // //                 </Text>

// // // //                 <Text style={styles.sectionSubtitle}>
// // // //                   Select a subject to enter your details
// // // //                 </Text>
// // // //               </View>

// // // //               <TouchableOpacity
// // // //                 style={styles.closeBtn}
// // // //                 activeOpacity={0.7}
// // // //                 onPress={() => setShowCourses(false)}
// // // //               >
// // // //                 <Icon
// // // //                   name="close"
// // // //                   size={20}
// // // //                   color="#64748B"
// // // //                 />
// // // //               </TouchableOpacity>
// // // //             </View>

// // // //             {/* AVAILABLE COURSES */}

// // // //             <ScrollView
// // // //               showsVerticalScrollIndicator={false}
// // // //               contentContainerStyle={styles.scrollList}
// // // //             >
// // // //               {availableCourses.length > 0 ? (
// // // //                 availableCourses.map((course, index) => (
// // // //                   <TouchableOpacity
// // // //                     key={getCourseId(course) ?? index}
// // // //                     style={styles.availableCard}
// // // //                     activeOpacity={0.7}
// // // //                     onPress={() => openGradeDialog(course)}
// // // //                   >
// // // //                     <View style={styles.availableLeft}>
// // // //                       <View style={styles.availableIconBox}>
// // // //                         <Icon
// // // //                           name="add-task"
// // // //                           size={20}
// // // //                           color={PRIMARY}
// // // //                         />
// // // //                       </View>

// // // //                       <View style={{ flex: 1 }}>
// // // //                         <Text
// // // //                           style={styles.availableName}
// // // //                           numberOfLines={2}
// // // //                         >
// // // //                           {getCourseName(course)}
// // // //                         </Text>

// // // //                         {(course.adminSetMinHourlyRate != null ||
// // // //                           course.admin_set_min_hourly_rate != null) && (
// // // //                           <Text style={styles.availableRate}>
// // // //                             Rs.{" "}
// // // //                             {course.adminSetMinHourlyRate ??
// // // //                               course.admin_set_min_hourly_rate}
// // // //                             {" - "}
// // // //                             {course.adminSetMaxHourlyRate ??
// // // //                               course.admin_set_max_hourly_rate}
// // // //                             {" / hour"}
// // // //                           </Text>
// // // //                         )}
// // // //                       </View>
// // // //                     </View>

// // // //                     <Icon
// // // //                       name="chevron-right"
// // // //                       size={22}
// // // //                       color="#94A3B8"
// // // //                     />
// // // //                   </TouchableOpacity>
// // // //                 ))
// // // //               ) : (
// // // //                 <View style={styles.emptyContainer}>
// // // //                   <View style={styles.emptyIconCircle}>
// // // //                     <Icon
// // // //                       name="check-circle-outline"
// // // //                       size={40}
// // // //                       color="#10B981"
// // // //                     />
// // // //                   </View>

// // // //                   <Text style={styles.emptyTitle}>
// // // //                     All Caught Up
// // // //                   </Text>

// // // //                   <Text style={styles.emptySubtext}>
// // // //                     No additional courses are currently available.
// // // //                   </Text>
// // // //                 </View>
// // // //               )}
// // // //             </ScrollView>
// // // //           </>
// // // //         )}
// // // //       </View>

// // // //       {/* =====================================================
// // // //           ADD COURSE MODAL
// // // //       ====================================================== */}

// // // //       <Modal
// // // //         visible={gradeModalVisible}
// // // //         transparent
// // // //         animationType="fade"
// // // //         onRequestClose={() => {
// // // //           if (!saving) {
// // // //             setGradeModalVisible(false);
// // // //           }
// // // //         }}
// // // //       >
// // // //         <View style={styles.modalOverlay}>
// // // //           <View style={styles.modalCard}>
// // // //             <ScrollView
// // // //               showsVerticalScrollIndicator={false}
// // // //               keyboardShouldPersistTaps="handled"
// // // //             >
// // // //               <View style={styles.modalHeader}>
// // // //                 <Text style={styles.modalTitle}>
// // // //                   Add Subject Details
// // // //                 </Text>

// // // //                 <Text
// // // //                   style={styles.modalCourseName}
// // // //                   numberOfLines={2}
// // // //                 >
// // // //                   {selectedCourse
// // // //                     ? getCourseName(selectedCourse)
// // // //                     : ""}
// // // //                 </Text>
// // // //               </View>

// // // //               {/* GRADE */}

// // // //               <View style={styles.inputGroup}>
// // // //                 <Text style={styles.inputLabel}>
// // // //                   Grade Achieved *
// // // //                 </Text>

// // // //                 <View style={styles.inputWrapper}>
// // // //                   <Icon
// // // //                     name="workspace-premium"
// // // //                     size={20}
// // // //                     color="#64748B"
// // // //                     style={styles.inputIcon}
// // // //                   />

// // // //                   <TextInput
// // // //                     style={styles.textInput}
// // // //                     placeholder="e.g. A, B, C, D, F"
// // // //                     placeholderTextColor="#94A3B8"
// // // //                     value={grade}
// // // //                     maxLength={1}
// // // //                     autoCapitalize="characters"
// // // //                     onChangeText={setGrade}
// // // //                   />
// // // //                 </View>
// // // //               </View>

// // // //               {/* INSTITUTE */}

// // // //               <View style={styles.inputGroup}>
// // // //                 <Text style={styles.inputLabel}>
// // // //                   Institute *
// // // //                 </Text>

// // // //                 <View style={styles.inputWrapper}>
// // // //                   <Icon
// // // //                     name="account-balance"
// // // //                     size={20}
// // // //                     color="#64748B"
// // // //                     style={styles.inputIcon}
// // // //                   />

// // // //                   <TextInput
// // // //                     style={styles.textInput}
// // // //                     placeholder="e.g. BIIT University"
// // // //                     placeholderTextColor="#94A3B8"
// // // //                     value={institute}
// // // //                     maxLength={150}
// // // //                     onChangeText={setInstitute}
// // // //                     autoCapitalize="words"
// // // //                   />
// // // //                 </View>
// // // //               </View>

// // // //               {/* HOURLY RATE */}

// // // //               <View style={styles.inputGroup}>
// // // //                 <Text style={styles.inputLabel}>
// // // //                   Hourly Rate (PKR) *
// // // //                 </Text>

// // // //                 <View style={styles.inputWrapper}>
// // // //                   <Icon
// // // //                     name="payments"
// // // //                     size={20}
// // // //                     color="#64748B"
// // // //                     style={styles.inputIcon}
// // // //                   />

// // // //                   <TextInput
// // // //                     style={styles.textInput}
// // // //                     placeholder="e.g. 1500"
// // // //                     placeholderTextColor="#94A3B8"
// // // //                     keyboardType="decimal-pad"
// // // //                     value={hourlyRate}
// // // //                     onChangeText={setHourlyRate}
// // // //                   />
// // // //                 </View>

// // // //                 {/* RATE RANGE LOADING */}

// // // //                 {loadingRateRange ? (
// // // //                   <View style={styles.rateRangeBox}>
// // // //                     <ActivityIndicator
// // // //                       size="small"
// // // //                       color={PRIMARY}
// // // //                     />

// // // //                     <Text style={styles.rateRangeText}>
// // // //                       Fetching minimum and maximum hourly rate...
// // // //                     </Text>
// // // //                   </View>
// // // //                 ) : rateRangeError ? (
// // // //                   /* RATE RANGE ERROR */

// // // //                   <View style={styles.rateRangeErrorBox}>
// // // //                     <Icon
// // // //                       name="error-outline"
// // // //                       size={17}
// // // //                       color="#DC2626"
// // // //                     />

// // // //                     <View style={{ flex: 1 }}>
// // // //                       <Text style={styles.rateRangeErrorText}>
// // // //                         {rateRangeError}
// // // //                       </Text>

// // // //                       <TouchableOpacity
// // // //                         activeOpacity={0.7}
// // // //                         onPress={() => {
// // // //                           const courseId = Number(
// // // //                             getCourseId(selectedCourse)
// // // //                           );

// // // //                           if (
// // // //                             Number.isInteger(courseId) &&
// // // //                             courseId > 0
// // // //                           ) {
// // // //                             fetchCourseRateRange(courseId);
// // // //                           }
// // // //                         }}
// // // //                         style={styles.retryRateButton}
// // // //                       >
// // // //                         <Text style={styles.retryRateButtonText}>
// // // //                           Retry
// // // //                         </Text>
// // // //                       </TouchableOpacity>
// // // //                     </View>
// // // //                   </View>
// // // //                 ) : minRate !== null && maxRate !== null ? (
// // // //                   /* SUCCESSFULLY FETCHED RATE RANGE */

// // // //                   <View style={styles.rateRangeBox}>
// // // //                     <Icon
// // // //                       name="info-outline"
// // // //                       size={16}
// // // //                       color="#64748B"
// // // //                     />

// // // //                     <Text style={styles.rateRangeText}>
// // // //                       Allowed rate: Rs. {minRate.toLocaleString()} - Rs.{" "}
// // // //                       {maxRate.toLocaleString()} / hour
// // // //                     </Text>
// // // //                   </View>
// // // //                 ) : null}
// // // //               </View>

// // // //               {/* PREVIOUS TEACHER */}

// // // //               <View style={styles.inputGroup}>
// // // //                 <Text style={styles.inputLabel}>
// // // //                   Previous Teacher *
// // // //                 </Text>

// // // //                 <View style={styles.inputWrapper}>
// // // //                   <Icon
// // // //                     name="person"
// // // //                     size={20}
// // // //                     color="#64748B"
// // // //                     style={styles.inputIcon}
// // // //                   />

// // // //                   <TextInput
// // // //                     style={styles.textInput}
// // // //                     placeholder="e.g. Sir Munir"
// // // //                     placeholderTextColor="#94A3B8"
// // // //                     value={previousTeacher}
// // // //                     maxLength={150}
// // // //                     onChangeText={setPreviousTeacher}
// // // //                     autoCapitalize="words"
// // // //                   />
// // // //                 </View>
// // // //               </View>

// // // //               {/* STUDY YEAR */}

// // // //               <View style={styles.inputGroup}>
// // // //                 <Text style={styles.inputLabel}>
// // // //                   Study Year (Optional)
// // // //                 </Text>

// // // //                 <View style={styles.inputWrapper}>
// // // //                   <Icon
// // // //                     name="calendar-today"
// // // //                     size={20}
// // // //                     color="#64748B"
// // // //                     style={styles.inputIcon}
// // // //                   />

// // // //                   <TextInput
// // // //                     style={styles.textInput}
// // // //                     placeholder="e.g. 2024"
// // // //                     placeholderTextColor="#94A3B8"
// // // //                     keyboardType="number-pad"
// // // //                     value={studyYear}
// // // //                     maxLength={4}
// // // //                     onChangeText={setStudyYear}
// // // //                   />
// // // //                 </View>
// // // //               </View>

// // // //               {/* PROGRAMMING SUBJECT */}

// // // //               <View style={styles.programmingBox}>
// // // //                 {renderCheckbox(
// // // //                   isProgrammingSubject,
// // // //                   toggleProgrammingSubject,
// // // //                   "Is this a Programming Subject?"
// // // //                 )}

// // // //                 <Text style={styles.programmingHelper}>
// // // //                   Check this option if the course involves programming.
// // // //                 </Text>
// // // //               </View>

// // // //               {/* CONDITIONAL PROGRAMMING DETAILS */}

// // // //               {isProgrammingSubject && (
// // // //                 <View style={styles.programmingDetails}>
// // // //                   <View style={styles.inputGroup}>
// // // //                     <Text style={styles.inputLabel}>
// // // //                       Programming Language *
// // // //                     </Text>

// // // //                     <View style={styles.inputWrapper}>
// // // //                       <Icon
// // // //                         name="code"
// // // //                         size={20}
// // // //                         color="#64748B"
// // // //                         style={styles.inputIcon}
// // // //                       />

// // // //                       <TextInput
// // // //                         style={styles.textInput}
// // // //                         placeholder="e.g. Java, C++, Python"
// // // //                         placeholderTextColor="#94A3B8"
// // // //                         value={programmingLanguage}
// // // //                         maxLength={100}
// // // //                         onChangeText={setProgrammingLanguage}
// // // //                         autoCapitalize="words"
// // // //                       />
// // // //                     </View>

// // // //                     <Text style={styles.helperText}>
// // // //                       Enter the exact language name available in the system.
// // // //                     </Text>
// // // //                   </View>

// // // //                   <View style={styles.labBox}>
// // // //                     <Text style={styles.labTitle}>
// // // //                       Programming Lab
// // // //                     </Text>

// // // //                     {renderCheckbox(
// // // //                       labCompleted,
// // // //                       toggleLabCompleted,
// // // //                       "I have completed / attended the lab"
// // // //                     )}

// // // //                     <Text style={styles.programmingHelper}>
// // // //                       Check this option if you have completed or attended
// // // //                       the practical lab.
// // // //                     </Text>
// // // //                   </View>
// // // //                 </View>
// // // //               )}

// // // //               {/* BUTTONS */}

// // // //               <View style={styles.modalButtons}>
// // // //                 <TouchableOpacity
// // // //                   style={[
// // // //                     styles.cancelBtn,
// // // //                     saving && styles.disabledButton,
// // // //                   ]}
// // // //                   activeOpacity={0.7}
// // // //                   disabled={saving}
// // // //                   onPress={() => setGradeModalVisible(false)}
// // // //                 >
// // // //                   <Text style={styles.cancelText}>
// // // //                     Cancel
// // // //                   </Text>
// // // //                 </TouchableOpacity>

// // // //                 <TouchableOpacity
// // // //                   style={[
// // // //                     styles.saveBtn,
// // // //                     (
// // // //                       saving ||
// // // //                       loadingRateRange ||
// // // //                       !!rateRangeError ||
// // // //                       minRate === null ||
// // // //                       maxRate === null
// // // //                     ) && styles.disabledButton,
// // // //                   ]}
// // // //                   activeOpacity={0.8}
// // // //                   disabled={
// // // //                     saving ||
// // // //                     loadingRateRange ||
// // // //                     !!rateRangeError ||
// // // //                     minRate === null ||
// // // //                     maxRate === null
// // // //                   }
// // // //                   onPress={addCourse}
// // // //                 >
// // // //                   {saving ? (
// // // //                     <ActivityIndicator color="#FFFFFF" />
// // // //                   ) : (
// // // //                     <Text style={styles.saveText}>
// // // //                       Save Course
// // // //                     </Text>
// // // //                   )}
// // // //                 </TouchableOpacity>
// // // //               </View>
// // // //             </ScrollView>
// // // //           </View>
// // // //         </View>
// // // //       </Modal>

// // // //       {/* BOTTOM NAVIGATION */}

// // // //       <View style={styles.bottomNav}>
// // // //         <TouchableOpacity
// // // //           style={styles.navItem}
// // // //           activeOpacity={0.7}
// // // //           onPress={() => navigation.navigate("TutorHome")}
// // // //         >
// // // //           <Icon
// // // //             name="calendar-month"
// // // //             size={22}
// // // //             color="#94A3B8"
// // // //           />

// // // //           <Text style={styles.inactiveTab}>
// // // //             Schedule
// // // //           </Text>
// // // //         </TouchableOpacity>

// // // //         <TouchableOpacity
// // // //           style={styles.navItem}
// // // //           activeOpacity={0.7}
// // // //           onPress={() =>
// // // //             navigation.navigate("TutorStudentRequest")
// // // //           }
// // // //         >
// // // //           <Icon
// // // //             name="description"
// // // //             size={22}
// // // //             color="#94A3B8"
// // // //           />

// // // //           <Text style={styles.inactiveTab}>
// // // //             Request
// // // //           </Text>
// // // //         </TouchableOpacity>

// // // //         <TouchableOpacity
// // // //           style={styles.navItem}
// // // //           activeOpacity={0.7}
// // // //           onPress={() =>
// // // //             navigation.navigate("TutorTodayClasses")
// // // //           }
// // // //         >
// // // //           <Icon
// // // //             name="school"
// // // //             size={22}
// // // //             color="#94A3B8"
// // // //           />

// // // //           <Text style={styles.inactiveTab}>
// // // //             Today
// // // //           </Text>
// // // //         </TouchableOpacity>

// // // //         <TouchableOpacity
// // // //           style={styles.navItem}
// // // //           activeOpacity={0.7}
// // // //         >
// // // //           <Icon
// // // //             name="add-box"
// // // //             size={22}
// // // //             color={PRIMARY}
// // // //           />

// // // //           <Text style={styles.activeTab}>
// // // //             Add
// // // //           </Text>
// // // //         </TouchableOpacity>
// // // //       </View>
// // // //     </SafeAreaView>
// // // //   );
// // // // };

// // // // export default TutorAddSubject;

// // // // // =============================================================
// // // // // STYLES
// // // // // =============================================================

// // // // const styles = StyleSheet.create({
// // // //   container: {
// // // //     flex: 1,
// // // //     backgroundColor: "#F8FAFC",
// // // //   },

// // // //   // HEADER

// // // //   header: {
// // // //     height: 60,
// // // //     backgroundColor: "#FFFFFF",
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     justifyContent: "space-between",
// // // //     paddingHorizontal: 16,
// // // //     borderBottomWidth: 1,
// // // //     borderBottomColor: "#F1F5F9",
// // // //     ...Platform.select({
// // // //       ios: {
// // // //         shadowColor: "#0F172A",
// // // //         shadowOffset: { width: 0, height: 2 },
// // // //         shadowOpacity: 0.04,
// // // //         shadowRadius: 8,
// // // //       },
// // // //       android: {
// // // //         elevation: 2,
// // // //       },
// // // //     }),
// // // //   },

// // // //   iconBtn: {
// // // //     width: 40,
// // // //     height: 40,
// // // //     borderRadius: 10,
// // // //     backgroundColor: "#F1F5F9",
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //   },

// // // //   headerCenter: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //   },

// // // //   logoImage: {
// // // //     width: 26,
// // // //     height: 26,
// // // //     marginRight: 8,
// // // //   },

// // // //   logoText: {
// // // //     fontSize: 16,
// // // //     fontWeight: "700",
// // // //     color: PRIMARY,
// // // //     letterSpacing: -0.3,
// // // //   },

// // // //   // CONTENT

// // // //   content: {
// // // //     flex: 1,
// // // //     paddingHorizontal: 16,
// // // //     paddingTop: 16,
// // // //   },

// // // //   sectionHeader: {
// // // //     flexDirection: "row",
// // // //     justifyContent: "space-between",
// // // //     alignItems: "center",
// // // //     marginBottom: 16,
// // // //   },

// // // //   sectionTitle: {
// // // //     fontSize: 18,
// // // //     fontWeight: "700",
// // // //     color: "#0F172A",
// // // //     letterSpacing: -0.3,
// // // //   },

// // // //   sectionSubtitle: {
// // // //     fontSize: 12,
// // // //     color: "#64748B",
// // // //     marginTop: 2,
// // // //   },

// // // //   countBadge: {
// // // //     backgroundColor: "#EEF2FF",
// // // //     paddingHorizontal: 10,
// // // //     paddingVertical: 4,
// // // //     borderRadius: 12,
// // // //   },

// // // //   countBadgeText: {
// // // //     fontSize: 12,
// // // //     fontWeight: "700",
// // // //     color: PRIMARY,
// // // //   },

// // // //   closeBtn: {
// // // //     width: 36,
// // // //     height: 36,
// // // //     borderRadius: 18,
// // // //     backgroundColor: "#F1F5F9",
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //   },

// // // //   scrollList: {
// // // //     paddingBottom: 100,
// // // //   },

// // // //   loadingContainer: {
// // // //     paddingVertical: 50,
// // // //     alignItems: "center",
// // // //   },

// // // //   loadingText: {
// // // //     color: "#64748B",
// // // //     marginTop: 10,
// // // //     fontSize: 13,
// // // //   },

// // // //   // COURSE CARD

// // // //   courseCard: {
// // // //     backgroundColor: "#FFFFFF",
// // // //     borderRadius: 16,
// // // //     padding: 16,
// // // //     marginBottom: 12,
// // // //     borderWidth: 1,
// // // //     borderColor: "#E2E8F0",
// // // //     ...Platform.select({
// // // //       ios: {
// // // //         shadowColor: "#0F172A",
// // // //         shadowOffset: { width: 0, height: 2 },
// // // //         shadowOpacity: 0.03,
// // // //         shadowRadius: 8,
// // // //       },
// // // //       android: {
// // // //         elevation: 1,
// // // //       },
// // // //     }),
// // // //   },

// // // //   cardHeader: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //   },

// // // //   courseIconBox: {
// // // //     width: 42,
// // // //     height: 42,
// // // //     borderRadius: 12,
// // // //     backgroundColor: "#EEF2FF",
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //     marginRight: 12,
// // // //   },

// // // //   courseInfo: {
// // // //     flex: 1,
// // // //   },

// // // //   courseName: {
// // // //     fontSize: 15,
// // // //     fontWeight: "700",
// // // //     color: "#0F172A",
// // // //     marginBottom: 4,
// // // //   },

// // // //   courseIdText: {
// // // //     fontSize: 11,
// // // //     color: "#94A3B8",
// // // //   },

// // // //   gradeBadge: {
// // // //     paddingHorizontal: 10,
// // // //     paddingVertical: 6,
// // // //     borderRadius: 8,
// // // //     marginLeft: 8,
// // // //   },

// // // //   gradeText: {
// // // //     fontSize: 12,
// // // //     fontWeight: "700",
// // // //   },

// // // //   cardDivider: {
// // // //     height: 1,
// // // //     backgroundColor: "#E2E8F0",
// // // //     marginVertical: 13,
// // // //   },

// // // //   cardSectionTitle: {
// // // //     fontSize: 12,
// // // //     fontWeight: "700",
// // // //     color: "#334155",
// // // //     marginBottom: 9,
// // // //     textTransform: "uppercase",
// // // //     letterSpacing: 0.4,
// // // //   },

// // // //   informationRow: {
// // // //     flexDirection: "row",
// // // //     alignItems: "flex-start",
// // // //     marginBottom: 8,
// // // //   },

// // // //   informationLabel: {
// // // //     fontSize: 12,
// // // //     fontWeight: "600",
// // // //     color: "#475569",
// // // //     marginLeft: 6,
// // // //     marginRight: 5,
// // // //   },

// // // //   informationValue: {
// // // //     flex: 1,
// // // //     fontSize: 12,
// // // //     color: "#64748B",
// // // //     lineHeight: 17,
// // // //   },

// // // //   verificationRow: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     marginBottom: 9,
// // // //   },

// // // //   verificationBadge: {
// // // //     paddingHorizontal: 9,
// // // //     paddingVertical: 4,
// // // //     borderRadius: 7,
// // // //     marginLeft: 5,
// // // //   },

// // // //   verificationText: {
// // // //     fontSize: 11,
// // // //     fontWeight: "700",
// // // //     textTransform: "capitalize",
// // // //   },

// // // //   // AVAILABLE COURSE

// // // //   availableCard: {
// // // //     backgroundColor: "#FFFFFF",
// // // //     borderRadius: 14,
// // // //     padding: 16,
// // // //     marginBottom: 10,
// // // //     borderWidth: 1,
// // // //     borderColor: "#E2E8F0",
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     justifyContent: "space-between",
// // // //   },

// // // //   availableLeft: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     flex: 1,
// // // //     marginRight: 10,
// // // //   },

// // // //   availableIconBox: {
// // // //     width: 36,
// // // //     height: 36,
// // // //     borderRadius: 10,
// // // //     backgroundColor: "#EEF2FF",
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //     marginRight: 12,
// // // //   },

// // // //   availableName: {
// // // //     fontSize: 14,
// // // //     fontWeight: "600",
// // // //     color: "#1E293B",
// // // //     flex: 1,
// // // //   },

// // // //   availableRate: {
// // // //     fontSize: 11,
// // // //     color: "#64748B",
// // // //     marginTop: 4,
// // // //   },

// // // //   // EMPTY

// // // //   emptyContainer: {
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //     paddingVertical: 48,
// // // //     paddingHorizontal: 24,
// // // //   },

// // // //   emptyIconCircle: {
// // // //     width: 72,
// // // //     height: 72,
// // // //     borderRadius: 36,
// // // //     backgroundColor: "#F1F5F9",
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //     marginBottom: 16,
// // // //   },

// // // //   emptyTitle: {
// // // //     fontSize: 16,
// // // //     fontWeight: "700",
// // // //     color: "#0F172A",
// // // //     marginBottom: 6,
// // // //   },

// // // //   emptySubtext: {
// // // //     fontSize: 13,
// // // //     color: "#64748B",
// // // //     textAlign: "center",
// // // //     lineHeight: 18,
// // // //   },

// // // //   // FLOATING BUTTON

// // // //   floatingBtn: {
// // // //     position: "absolute",
// // // //     right: 20,
// // // //     bottom: 80,
// // // //     width: 56,
// // // //     height: 56,
// // // //     borderRadius: 28,
// // // //     backgroundColor: PRIMARY,
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //     ...Platform.select({
// // // //       ios: {
// // // //         shadowColor: PRIMARY,
// // // //         shadowOffset: { width: 0, height: 6 },
// // // //         shadowOpacity: 0.35,
// // // //         shadowRadius: 10,
// // // //       },
// // // //       android: {
// // // //         elevation: 6,
// // // //       },
// // // //     }),
// // // //   },

// // // //   // MODAL

// // // //   modalOverlay: {
// // // //     flex: 1,
// // // //     backgroundColor: "rgba(15, 23, 42, 0.6)",
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //     padding: 20,
// // // //   },

// // // //   modalCard: {
// // // //     width: "100%",
// // // //     maxHeight: "90%",
// // // //     backgroundColor: "#FFFFFF",
// // // //     borderRadius: 20,
// // // //     padding: 24,
// // // //     ...Platform.select({
// // // //       ios: {
// // // //         shadowColor: "#0F172A",
// // // //         shadowOffset: { width: 0, height: 10 },
// // // //         shadowOpacity: 0.15,
// // // //         shadowRadius: 20,
// // // //       },
// // // //       android: {
// // // //         elevation: 8,
// // // //       },
// // // //     }),
// // // //   },

// // // //   modalHeader: {
// // // //     marginBottom: 20,
// // // //   },

// // // //   modalTitle: {
// // // //     fontSize: 18,
// // // //     fontWeight: "700",
// // // //     color: "#0F172A",
// // // //   },

// // // //   modalCourseName: {
// // // //     fontSize: 14,
// // // //     color: PRIMARY,
// // // //     fontWeight: "600",
// // // //     marginTop: 4,
// // // //   },

// // // //   // INPUTS

// // // //   inputGroup: {
// // // //     marginBottom: 16,
// // // //   },

// // // //   inputLabel: {
// // // //     fontSize: 12,
// // // //     fontWeight: "600",
// // // //     color: "#475569",
// // // //     marginBottom: 6,
// // // //     textTransform: "uppercase",
// // // //     letterSpacing: 0.4,
// // // //   },

// // // //   inputWrapper: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     backgroundColor: "#F8FAFC",
// // // //     borderWidth: 1,
// // // //     borderColor: "#E2E8F0",
// // // //     borderRadius: 12,
// // // //     paddingHorizontal: 12,
// // // //     minHeight: 48,
// // // //   },

// // // //   inputIcon: {
// // // //     marginRight: 8,
// // // //   },

// // // //   textInput: {
// // // //     flex: 1,
// // // //     fontSize: 15,
// // // //     color: "#0F172A",
// // // //     fontWeight: "600",
// // // //     paddingVertical: 10,
// // // //   },

// // // //   helperText: {
// // // //     fontSize: 11,
// // // //     color: "#94A3B8",
// // // //     marginTop: 5,
// // // //     lineHeight: 16,
// // // //   },

// // // //   // RATE RANGE

// // // //   rateRangeBox: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     backgroundColor: "#F1F5F9",
// // // //     borderRadius: 8,
// // // //     paddingHorizontal: 10,
// // // //     paddingVertical: 8,
// // // //     marginTop: 7,
// // // //   },

// // // //   rateRangeText: {
// // // //     fontSize: 11,
// // // //     color: "#64748B",
// // // //     marginLeft: 6,
// // // //     fontWeight: "500",
// // // //     flex: 1,
// // // //   },

// // // //   rateRangeErrorBox: {
// // // //     flexDirection: "row",
// // // //     alignItems: "flex-start",
// // // //     backgroundColor: "#FEF2F2",
// // // //     borderRadius: 8,
// // // //     paddingHorizontal: 10,
// // // //     paddingVertical: 9,
// // // //     marginTop: 7,
// // // //     borderWidth: 1,
// // // //     borderColor: "#FECACA",
// // // //   },

// // // //   rateRangeErrorText: {
// // // //     fontSize: 11,
// // // //     color: "#B91C1C",
// // // //     marginLeft: 6,
// // // //     fontWeight: "500",
// // // //     lineHeight: 16,
// // // //   },

// // // //   retryRateButton: {
// // // //     alignSelf: "flex-start",
// // // //     marginTop: 7,
// // // //     marginLeft: 6,
// // // //     paddingHorizontal: 12,
// // // //     paddingVertical: 5,
// // // //     borderRadius: 6,
// // // //     backgroundColor: "#FEE2E2",
// // // //   },

// // // //   retryRateButtonText: {
// // // //     fontSize: 11,
// // // //     fontWeight: "700",
// // // //     color: "#B91C1C",
// // // //   },

// // // //   // PROGRAMMING

// // // //   programmingBox: {
// // // //     backgroundColor: "#F8FAFC",
// // // //     borderWidth: 1,
// // // //     borderColor: "#E2E8F0",
// // // //     borderRadius: 12,
// // // //     padding: 12,
// // // //     marginBottom: 16,
// // // //   },

// // // //   programmingDetails: {
// // // //     backgroundColor: "#F8FAFC",
// // // //     borderRadius: 12,
// // // //     padding: 12,
// // // //     marginBottom: 12,
// // // //     borderWidth: 1,
// // // //     borderColor: "#DCEAE7",
// // // //   },

// // // //   checkboxRow: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     minHeight: 36,
// // // //   },

// // // //   checkboxText: {
// // // //     fontSize: 13,
// // // //     fontWeight: "600",
// // // //     color: "#334155",
// // // //     marginLeft: 9,
// // // //     flex: 1,
// // // //   },

// // // //   programmingHelper: {
// // // //     fontSize: 11,
// // // //     color: "#94A3B8",
// // // //     marginLeft: 34,
// // // //     marginTop: 3,
// // // //     lineHeight: 16,
// // // //   },

// // // //   labBox: {
// // // //     backgroundColor: "#FFFFFF",
// // // //     borderRadius: 10,
// // // //     padding: 10,
// // // //     borderWidth: 1,
// // // //     borderColor: "#E2E8F0",
// // // //   },

// // // //   labTitle: {
// // // //     fontSize: 12,
// // // //     fontWeight: "700",
// // // //     color: "#475569",
// // // //     marginBottom: 6,
// // // //     textTransform: "uppercase",
// // // //   },

// // // //   // MODAL BUTTONS

// // // //   modalButtons: {
// // // //     flexDirection: "row",
// // // //     marginTop: 8,
// // // //     marginBottom: 5,
// // // //   },

// // // //   cancelBtn: {
// // // //     flex: 1,
// // // //     height: 48,
// // // //     borderRadius: 12,
// // // //     backgroundColor: "#F1F5F9",
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //     marginRight: 6,
// // // //   },

// // // //   saveBtn: {
// // // //     flex: 1,
// // // //     height: 48,
// // // //     borderRadius: 12,
// // // //     backgroundColor: PRIMARY,
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //     marginLeft: 6,
// // // //   },

// // // //   disabledButton: {
// // // //     opacity: 0.6,
// // // //   },

// // // //   cancelText: {
// // // //     fontSize: 14,
// // // //     fontWeight: "600",
// // // //     color: "#64748B",
// // // //   },

// // // //   saveText: {
// // // //     fontSize: 14,
// // // //     fontWeight: "700",
// // // //     color: "#FFFFFF",
// // // //   },

// // // //   // BOTTOM NAVIGATION

// // // //   bottomNav: {
// // // //     flexDirection: "row",
// // // //     height: 60,
// // // //     backgroundColor: "#FFFFFF",
// // // //     borderTopWidth: 1,
// // // //     borderTopColor: "#F1F5F9",
// // // //     position: "absolute",
// // // //     bottom: 0,
// // // //     left: 0,
// // // //     right: 0,
// // // //   },

// // // //   navItem: {
// // // //     flex: 1,
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //   },

// // // //   inactiveTab: {
// // // //     fontSize: 11,
// // // //     fontWeight: "500",
// // // //     color: "#94A3B8",
// // // //     marginTop: 2,
// // // //   },

// // // //   activeTab: {
// // // //     fontSize: 11,
// // // //     fontWeight: "700",
// // // //     color: PRIMARY,
// // // //     marginTop: 2,
// // // //   },
// // // // });

















































// // // // // import React, { useEffect, useState } from "react";
// // // // // import {
// // // // //   View,
// // // // //   Text,
// // // // //   StyleSheet,
// // // // //   SafeAreaView,
// // // // //   TouchableOpacity,
// // // // //   Image,
// // // // //   ScrollView,
// // // // //   Alert,
// // // // //   Modal,
// // // // //   TextInput,
// // // // //   StatusBar,
// // // // //   Platform,
// // // // //   ActivityIndicator,
// // // // // } from "react-native";

// // // // // import Icon from "react-native-vector-icons/MaterialIcons";
// // // // // import AsyncStorage from "@react-native-async-storage/async-storage";
// // // // // import colors from "../utils/colors";
// // // // // import { BASE_URL } from "../../config/api";

// // // // // const PRIMARY = colors.primary || "#1E8E7E";

// // // // // const TutorAddSubject = ({ navigation }) => {
// // // // //   // =========================================================
// // // // //   // COURSES
// // // // //   // =========================================================

// // // // //   const [myCourses, setMyCourses] = useState([]);
// // // // //   const [totalCourses, setTotalCourses] = useState(0);
// // // // //   const [availableCourses, setAvailableCourses] = useState([]);
// // // // //   const [showCourses, setShowCourses] = useState(false);

// // // // //   // =========================================================
// // // // //   // MODAL
// // // // //   // =========================================================

// // // // //   const [gradeModalVisible, setGradeModalVisible] = useState(false);
// // // // //   const [selectedCourse, setSelectedCourse] = useState(null);

// // // // //   // =========================================================
// // // // //   // COURSE DETAILS
// // // // //   // =========================================================

// // // // //   const [grade, setGrade] = useState("");
// // // // //   const [institute, setInstitute] = useState("");
// // // // //   const [hourlyRate, setHourlyRate] = useState("");
// // // // //   const [previousTeacher, setPreviousTeacher] = useState("");
// // // // //   const [studyYear, setStudyYear] = useState("");

// // // // //   // =========================================================
// // // // //   // PROGRAMMING SUBJECT DETAILS
// // // // //   // =========================================================

// // // // //   const [isProgrammingSubject, setIsProgrammingSubject] =
// // // // //     useState(false);

// // // // //   const [programmingLanguage, setProgrammingLanguage] =
// // // // //     useState("");

// // // // //   const [labCompleted, setLabCompleted] = useState(false);

// // // // //   // =========================================================
// // // // //   // ADMIN HOURLY RATE
// // // // //   // =========================================================

// // // // //   const [minRate, setMinRate] = useState(null);
// // // // //   const [maxRate, setMaxRate] = useState(null);

// // // // //   // =========================================================
// // // // //   // LOADING
// // // // //   // =========================================================

// // // // //   const [saving, setSaving] = useState(false);
// // // // //   const [loadingCourses, setLoadingCourses] = useState(false);
// // // // //   const [loadingMyCourses, setLoadingMyCourses] = useState(false);

// // // // //   useEffect(() => {
// // // // //     fetchMyCourses();
// // // // //   }, []);

// // // // //   // =========================================================
// // // // //   // HELPERS
// // // // //   // =========================================================

// // // // //   const getCourseId = (course) => {
// // // // //     return (
// // // // //       course?.course_id ??
// // // // //       course?.courseId ??
// // // // //       course?.id
// // // // //     );
// // // // //   };

// // // // //   const getCourseName = (course) => {
// // // // //     return (
// // // // //       course?.course_name ||
// // // // //       course?.courseTitle ||
// // // // //       course?.course_title ||
// // // // //       "Course"
// // // // //     );
// // // // //   };

// // // // //   const getResponseData = async (response) => {
// // // // //     const text = await response.text();

// // // // //     if (!text) return {};

// // // // //     try {
// // // // //       return JSON.parse(text);
// // // // //     } catch {
// // // // //       return { message: text };
// // // // //     }
// // // // //   };

// // // // //   const getValue = (value, fallback = "Not available") => {
// // // // //     if (value === null || value === undefined || value === "") {
// // // // //       return fallback;
// // // // //     }

// // // // //     return String(value);
// // // // //   };

// // // // //   const getGradeColor = (g) => {
// // // // //     switch (String(g || "").toUpperCase()) {
// // // // //       case "A":
// // // // //         return "#10B981";
// // // // //       case "B":
// // // // //         return "#3B82F6";
// // // // //       case "C":
// // // // //         return "#F59E0B";
// // // // //       case "D":
// // // // //         return "#EF4444";
// // // // //       case "F":
// // // // //         return "#DC2626";
// // // // //       default:
// // // // //         return "#64748B";
// // // // //     }
// // // // //   };

// // // // //   const getVerificationColor = (status) => {
// // // // //     switch (String(status || "").toLowerCase()) {
// // // // //       case "verified":
// // // // //       case "approved":
// // // // //         return "#10B981";

// // // // //       case "rejected":
// // // // //       case "failed":
// // // // //         return "#EF4444";

// // // // //       case "pending":
// // // // //         return "#F59E0B";

// // // // //       default:
// // // // //         return "#64748B";
// // // // //     }
// // // // //   };

// // // // //   const formatDate = (dateValue) => {
// // // // //     if (!dateValue) return "Not available";

// // // // //     const date = new Date(dateValue);

// // // // //     if (Number.isNaN(date.getTime())) {
// // // // //       return String(dateValue);
// // // // //     }

// // // // //     return date.toLocaleDateString();
// // // // //   };

// // // // //   // =========================================================
// // // // //   // RESET FORM
// // // // //   // =========================================================

// // // // //   const resetForm = () => {
// // // // //     setSelectedCourse(null);

// // // // //     setGrade("");
// // // // //     setInstitute("");
// // // // //     setHourlyRate("");

// // // // //     setPreviousTeacher("");
// // // // //     setStudyYear("");

// // // // //     setIsProgrammingSubject(false);
// // // // //     setProgrammingLanguage("");
// // // // //     setLabCompleted(false);

// // // // //     setMinRate(null);
// // // // //     setMaxRate(null);
// // // // //   };

// // // // //   // =========================================================
// // // // //   // GET MY COURSES
// // // // //   // UPDATED ACCORDING TO NEW BACKEND RESPONSE
// // // // //   // =========================================================

// // // // //   const fetchMyCourses = async () => {
// // // // //     try {
// // // // //       setLoadingMyCourses(true);

// // // // //       const token = await AsyncStorage.getItem("token");

// // // // //       if (!token) {
// // // // //         Alert.alert(
// // // // //           "Session Expired",
// // // // //           "Please login again."
// // // // //         );
// // // // //         return;
// // // // //       }

// // // // //       const res = await fetch(
// // // // //         `${BASE_URL}/Tutor/my-courses`,
// // // // //         {
// // // // //           method: "GET",
// // // // //           headers: {
// // // // //             Authorization: `Bearer ${token}`,
// // // // //             Accept: "application/json",
// // // // //           },
// // // // //         }
// // // // //       );

// // // // //       const data = await getResponseData(res);

// // // // //       console.log("My Courses API Response:", data);

// // // // //       if (res.ok) {
// // // // //         // IMPORTANT:
// // // // //         // New backend returns:
// // // // //         // {
// // // // //         //   message: "...",
// // // // //         //   total_courses: 1,
// // // // //         //   courses: [...]
// // // // //         // }

// // // // //         const courses = Array.isArray(data.courses)
// // // // //           ? data.courses
// // // // //           : [];

// // // // //         setMyCourses(courses);

// // // // //         setTotalCourses(
// // // // //           data.total_courses ?? courses.length
// // // // //         );
// // // // //       } else {
// // // // //         console.log("My Courses Error:", data);

// // // // //         Alert.alert(
// // // // //           "Error",
// // // // //           data.message || "Unable to load your courses."
// // // // //         );
// // // // //       }
// // // // //     } catch (error) {
// // // // //       console.log("Fetch My Courses Error:", error);

// // // // //       Alert.alert(
// // // // //         "Connection Error",
// // // // //         "Unable to load your courses. Please try again."
// // // // //       );
// // // // //     } finally {
// // // // //       setLoadingMyCourses(false);
// // // // //     }
// // // // //   };

// // // // //   // =========================================================
// // // // //   // GET ALL AVAILABLE COURSES
// // // // //   // =========================================================

// // // // //   const fetchAllCourses = async () => {
// // // // //     try {
// // // // //       setLoadingCourses(true);

// // // // //       const token = await AsyncStorage.getItem("token");

// // // // //       if (!token) {
// // // // //         Alert.alert(
// // // // //           "Session Expired",
// // // // //           "Please login again."
// // // // //         );
// // // // //         return;
// // // // //       }

// // // // //       const res = await fetch(
// // // // //         `${BASE_URL}/Tutor/all-courses`,
// // // // //         {
// // // // //           method: "GET",
// // // // //           headers: {
// // // // //             Authorization: `Bearer ${token}`,
// // // // //             Accept: "application/json",
// // // // //           },
// // // // //         }
// // // // //       );

// // // // //       const data = await getResponseData(res);

// // // // //       if (res.ok) {
// // // // //         setAvailableCourses(
// // // // //           Array.isArray(data)
// // // // //             ? data
// // // // //             : Array.isArray(data.courses)
// // // // //             ? data.courses
// // // // //             : []
// // // // //         );

// // // // //         setShowCourses(true);
// // // // //       } else {
// // // // //         console.log("All Courses Error:", data);

// // // // //         Alert.alert(
// // // // //           "Error",
// // // // //           data.message || "Unable to load available courses."
// // // // //         );
// // // // //       }
// // // // //     } catch (error) {
// // // // //       console.log("Fetch All Courses Error:", error);

// // // // //       Alert.alert(
// // // // //         "Error",
// // // // //         "Unable to connect to the server."
// // // // //       );
// // // // //     } finally {
// // // // //       setLoadingCourses(false);
// // // // //     }
// // // // //   };

// // // // //   // =========================================================
// // // // //   // OPEN COURSE DETAILS MODAL
// // // // //   // =========================================================

// // // // //   const openGradeDialog = (course) => {
// // // // //     resetForm();

// // // // //     setSelectedCourse(course);

// // // // //     const courseMinRate =
// // // // //       course?.adminSetMinHourlyRate ??
// // // // //       course?.admin_set_min_hourly_rate ??
// // // // //       course?.minRate ??
// // // // //       course?.min_rate ??
// // // // //       null;

// // // // //     const courseMaxRate =
// // // // //       course?.adminSetMaxHourlyRate ??
// // // // //       course?.admin_set_max_hourly_rate ??
// // // // //       course?.maxRate ??
// // // // //       course?.max_rate ??
// // // // //       null;

// // // // //     setMinRate(
// // // // //       courseMinRate !== null
// // // // //         ? Number(courseMinRate)
// // // // //         : null
// // // // //     );

// // // // //     setMaxRate(
// // // // //       courseMaxRate !== null
// // // // //         ? Number(courseMaxRate)
// // // // //         : null
// // // // //     );

// // // // //     setGradeModalVisible(true);
// // // // //   };

// // // // //   // =========================================================
// // // // //   // CHECKBOXES
// // // // //   // =========================================================

// // // // //   const toggleProgrammingSubject = () => {
// // // // //     const newValue = !isProgrammingSubject;

// // // // //     setIsProgrammingSubject(newValue);

// // // // //     if (!newValue) {
// // // // //       setProgrammingLanguage("");
// // // // //       setLabCompleted(false);
// // // // //     }
// // // // //   };

// // // // //   const toggleLabCompleted = () => {
// // // // //     setLabCompleted((previous) => !previous);
// // // // //   };

// // // // //   const renderCheckbox = (checked, onPress, label) => (
// // // // //     <TouchableOpacity
// // // // //       style={styles.checkboxRow}
// // // // //       activeOpacity={0.7}
// // // // //       onPress={onPress}
// // // // //     >
// // // // //       <Icon
// // // // //         name={
// // // // //           checked
// // // // //             ? "check-box"
// // // // //             : "check-box-outline-blank"
// // // // //         }
// // // // //         size={25}
// // // // //         color={checked ? PRIMARY : "#94A3B8"}
// // // // //       />

// // // // //       <Text style={styles.checkboxText}>
// // // // //         {label}
// // // // //       </Text>
// // // // //     </TouchableOpacity>
// // // // //   );

// // // // //   // =========================================================
// // // // //   // ADD COURSE
// // // // //   // =========================================================

// // // // //   const addCourse = async () => {
// // // // //     if (saving) return;

// // // // //     if (!selectedCourse) {
// // // // //       Alert.alert("Error", "Please select a course.");
// // // // //       return;
// // // // //     }

// // // // //     // COURSE ID
// // // // //     const courseId = Number(getCourseId(selectedCourse));

// // // // //     if (!Number.isInteger(courseId) || courseId <= 0) {
// // // // //       Alert.alert(
// // // // //         "Invalid Course",
// // // // //         "Please select a valid course."
// // // // //       );
// // // // //       return;
// // // // //     }

// // // // //     // GRADE
// // // // //     const enteredGrade = grade.trim().toUpperCase();

// // // // //     if (!["A", "B", "C", "D", "F"].includes(enteredGrade)) {
// // // // //       Alert.alert(
// // // // //         "Invalid Grade",
// // // // //         "Please enter A, B, C, D or F."
// // // // //       );
// // // // //       return;
// // // // //     }

// // // // //     // INSTITUTE
// // // // //     const enteredInstitute = institute.trim();

// // // // //     if (!enteredInstitute) {
// // // // //       Alert.alert(
// // // // //         "Institute Required",
// // // // //         "Please enter your institute."
// // // // //       );
// // // // //       return;
// // // // //     }

// // // // //     if (enteredInstitute.length > 150) {
// // // // //       Alert.alert(
// // // // //         "Invalid Institute",
// // // // //         "Institute name cannot exceed 150 characters."
// // // // //       );
// // // // //       return;
// // // // //     }

// // // // //     // HOURLY RATE
// // // // //     const rate = Number(hourlyRate);

// // // // //     if (!Number.isFinite(rate) || rate <= 0) {
// // // // //       Alert.alert(
// // // // //         "Invalid Hourly Rate",
// // // // //         "Please enter a valid hourly rate."
// // // // //       );
// // // // //       return;
// // // // //     }

// // // // //     // ADMIN MINIMUM / MAXIMUM RATE
// // // // //     if (
// // // // //       minRate !== null &&
// // // // //       maxRate !== null &&
// // // // //       (rate < minRate || rate > maxRate)
// // // // //     ) {
// // // // //       Alert.alert(
// // // // //         "Invalid Hourly Rate",
// // // // //         `You can set hourly rate between Rs. ${minRate} and Rs. ${maxRate}.`
// // // // //       );
// // // // //       return;
// // // // //     }

// // // // //     // PREVIOUS TEACHER
// // // // //     const enteredPreviousTeacher = previousTeacher.trim();

// // // // //     if (!enteredPreviousTeacher) {
// // // // //       Alert.alert(
// // // // //         "Previous Teacher Required",
// // // // //         "Please enter the name of your previous teacher."
// // // // //       );
// // // // //       return;
// // // // //     }

// // // // //     if (enteredPreviousTeacher.length > 150) {
// // // // //       Alert.alert(
// // // // //         "Invalid Teacher Name",
// // // // //         "Teacher name cannot exceed 150 characters."
// // // // //       );
// // // // //       return;
// // // // //     }

// // // // //     // STUDY YEAR
// // // // //     let enteredStudyYear = null;

// // // // //     if (studyYear.trim() !== "") {
// // // // //       const year = Number(studyYear);

// // // // //       if (
// // // // //         !Number.isInteger(year) ||
// // // // //         year < 1900 ||
// // // // //         year > new Date().getFullYear()
// // // // //       ) {
// // // // //         Alert.alert(
// // // // //           "Invalid Study Year",
// // // // //           "Please enter a valid study year."
// // // // //         );
// // // // //         return;
// // // // //       }

// // // // //       enteredStudyYear = year;
// // // // //     }

// // // // //     // PROGRAMMING SUBJECT
// // // // //     let enteredProgrammingLanguage = null;
// // // // //     let enteredLabCompleted = null;

// // // // //     if (isProgrammingSubject) {
// // // // //       enteredProgrammingLanguage = programmingLanguage.trim();

// // // // //       if (!enteredProgrammingLanguage) {
// // // // //         Alert.alert(
// // // // //           "Programming Language Required",
// // // // //           "Please enter the programming language."
// // // // //         );
// // // // //         return;
// // // // //       }

// // // // //       if (enteredProgrammingLanguage.length > 100) {
// // // // //         Alert.alert(
// // // // //           "Invalid Programming Language",
// // // // //           "Programming language cannot exceed 100 characters."
// // // // //         );
// // // // //         return;
// // // // //       }

// // // // //       enteredLabCompleted = labCompleted;
// // // // //     }

// // // // //     // API REQUEST
// // // // //     try {
// // // // //       setSaving(true);

// // // // //       const token = await AsyncStorage.getItem("token");

// // // // //       if (!token) {
// // // // //         Alert.alert(
// // // // //           "Session Expired",
// // // // //           "Please login again."
// // // // //         );
// // // // //         return;
// // // // //       }

// // // // //       const requestBody = {
// // // // //         courses: [
// // // // //           {
// // // // //             courseId: courseId,
// // // // //             grade: enteredGrade,
// // // // //             institute: enteredInstitute,
// // // // //             hourlyRate: rate,
// // // // //             previousTeacher: enteredPreviousTeacher,
// // // // //             studyYear: enteredStudyYear,
// // // // //             isProgrammingSubject: isProgrammingSubject,
// // // // //             programmingLanguage: enteredProgrammingLanguage,
// // // // //             labCompleted: enteredLabCompleted,
// // // // //           },
// // // // //         ],
// // // // //       };

// // // // //       console.log(
// // // // //         "Add Course Request:",
// // // // //         JSON.stringify(requestBody, null, 2)
// // // // //       );

// // // // //       const res = await fetch(
// // // // //         `${BASE_URL}/Tutor/add-courses`,
// // // // //         {
// // // // //           method: "POST",
// // // // //           headers: {
// // // // //             "Content-Type": "application/json",
// // // // //             Authorization: `Bearer ${token}`,
// // // // //             Accept: "application/json",
// // // // //           },
// // // // //           body: JSON.stringify(requestBody),
// // // // //         }
// // // // //       );

// // // // //       const data = await getResponseData(res);

// // // // //       console.log("Add Course Response:", data);

// // // // //       if (res.ok) {
// // // // //         const courseName = getCourseName(selectedCourse);

// // // // //         setGradeModalVisible(false);
// // // // //         setShowCourses(false);

// // // // //         resetForm();

// // // // //         await fetchMyCourses();

// // // // //         Alert.alert(
// // // // //           "Success",
// // // // //           `${courseName} added successfully.\n\nAdded: ${
// // // // //             data.added ?? 1
// // // // //           }\nSkipped: ${data.skipped ?? 0}`
// // // // //         );
// // // // //       } else {
// // // // //         if (
// // // // //           data?.minRate !== undefined &&
// // // // //           data?.maxRate !== undefined
// // // // //         ) {
// // // // //           Alert.alert(
// // // // //             "Invalid Hourly Rate",
// // // // //             data.message ||
// // // // //               `Allowed rate: Rs. ${data.minRate} - Rs. ${data.maxRate}.`
// // // // //           );
// // // // //         } else {
// // // // //           Alert.alert(
// // // // //             "Error",
// // // // //             data.message || "Unable to add course."
// // // // //           );
// // // // //         }
// // // // //       }
// // // // //     } catch (error) {
// // // // //       console.log("Add Course Error:", error);

// // // // //       Alert.alert(
// // // // //         "Error",
// // // // //         "Something went wrong while adding the course."
// // // // //       );
// // // // //     } finally {
// // // // //       setSaving(false);
// // // // //     }
// // // // //   };

// // // // //   // =========================================================
// // // // //   // RENDER COURSE INFORMATION ROW
// // // // //   // =========================================================

// // // // //   const renderDetailRow = (
// // // // //     icon,
// // // // //     label,
// // // // //     value,
// // // // //     valueColor = "#64748B"
// // // // //   ) => (
// // // // //     <View style={styles.informationRow}>
// // // // //       <Icon
// // // // //         name={icon}
// // // // //         size={15}
// // // // //         color="#64748B"
// // // // //       />

// // // // //       <Text style={styles.informationLabel}>
// // // // //         {label}:
// // // // //       </Text>

// // // // //       <Text
// // // // //         style={[
// // // // //           styles.informationValue,
// // // // //           { color: valueColor },
// // // // //         ]}
// // // // //       >
// // // // //         {getValue(value)}
// // // // //       </Text>
// // // // //     </View>
// // // // //   );

// // // // //   // =========================================================
// // // // //   // RENDER MY COURSE CARD
// // // // //   // =========================================================

// // // // //   const renderMyCourseCard = (course, index) => {
// // // // //     const programming =
// // // // //       course.is_programming_subject ??
// // // // //       course.isProgrammingSubject ??
// // // // //       false;

// // // // //     const verificationStatus =
// // // // //       course.grade_verification_status ??
// // // // //       course.gradeVerificationStatus ??
// // // // //       "Pending";

// // // // //     const language =
// // // // //       course.programming_language ??
// // // // //       course.programmingLanguage;

// // // // //     const labValue =
// // // // //       course.lab_completed ??
// // // // //       course.labCompleted;

// // // // //     return (
// // // // //       <View
// // // // //         key={course.course_id ?? course.courseId ?? index}
// // // // //         style={styles.courseCard}
// // // // //       >
// // // // //         {/* COURSE HEADER */}

// // // // //         <View style={styles.cardHeader}>
// // // // //           <View style={styles.courseIconBox}>
// // // // //             <Icon
// // // // //               name="menu-book"
// // // // //               size={21}
// // // // //               color={PRIMARY}
// // // // //             />
// // // // //           </View>

// // // // //           <View style={styles.courseInfo}>
// // // // //             <Text
// // // // //               style={styles.courseName}
// // // // //               numberOfLines={2}
// // // // //             >
// // // // //               {getCourseName(course)}
// // // // //             </Text>

// // // // //             <Text style={styles.courseIdText}>
// // // // //               Course ID: {course.course_id ?? course.courseId}
// // // // //             </Text>
// // // // //           </View>

// // // // //           <View
// // // // //             style={[
// // // // //               styles.gradeBadge,
// // // // //               {
// // // // //                 backgroundColor:
// // // // //                   `${getGradeColor(course.grade)}15`,
// // // // //               },
// // // // //             ]}
// // // // //           >
// // // // //             <Text
// // // // //               style={[
// // // // //                 styles.gradeText,
// // // // //                 { color: getGradeColor(course.grade) },
// // // // //               ]}
// // // // //             >
// // // // //               Grade {getValue(course.grade, "-")}
// // // // //             </Text>
// // // // //           </View>
// // // // //         </View>

// // // // //         <View style={styles.cardDivider} />

// // // // //         {/* BASIC COURSE INFORMATION */}

// // // // //         <Text style={styles.cardSectionTitle}>
// // // // //           Course Information
// // // // //         </Text>

// // // // //         {renderDetailRow(
// // // // //           "account-balance",
// // // // //           "Institute",
// // // // //           course.institute
// // // // //         )}

// // // // //         {renderDetailRow(
// // // // //           "payments",
// // // // //           "Hourly Rate",
// // // // //           `Rs. ${course.hourly_rate ?? course.hourlyRate ?? 0} / hour`,
// // // // //           "#10B981"
// // // // //         )}

// // // // //         {/* PREVIOUS TEACHER */}

// // // // //         <View style={styles.cardDivider} />

// // // // //         <Text style={styles.cardSectionTitle}>
// // // // //           Previous Teacher Information
// // // // //         </Text>

// // // // //         {renderDetailRow(
// // // // //           "person",
// // // // //           "Teacher",
// // // // //           course.previous_teacher ??
// // // // //             course.previousTeacher
// // // // //         )}

// // // // //         {renderDetailRow(
// // // // //           "account-balance",
// // // // //           "Teacher Institute",
// // // // //           course.previous_teacher_institute ??
// // // // //             course.previousTeacherInstitute
// // // // //         )}

// // // // //         {renderDetailRow(
// // // // //           "calendar-today",
// // // // //           "Study Year",
// // // // //           course.study_year ??
// // // // //             course.studyYear
// // // // //         )}

// // // // //         {renderDetailRow(
// // // // //           "description",
// // // // //           "Description",
// // // // //           course.previous_teacher_description ??
// // // // //             course.previousTeacherDescription
// // // // //         )}

// // // // //         {/* PROGRAMMING INFORMATION */}

// // // // //         <View style={styles.cardDivider} />

// // // // //         <Text style={styles.cardSectionTitle}>
// // // // //           Programming Information
// // // // //         </Text>

// // // // //         {renderDetailRow(
// // // // //           "code",
// // // // //           "Programming Subject",
// // // // //           programming ? "Yes" : "No",
// // // // //           programming ? "#10B981" : "#64748B"
// // // // //         )}

// // // // //         {programming && (
// // // // //           <>
// // // // //             {renderDetailRow(
// // // // //               "code",
// // // // //               "Programming Language",
// // // // //               language
// // // // //             )}

// // // // //             {renderDetailRow(
// // // // //               "science",
// // // // //               "Lab Completed",
// // // // //               labValue === true
// // // // //                 ? "Yes"
// // // // //                 : labValue === false
// // // // //                 ? "No"
// // // // //                 : "Not available",
// // // // //               labValue === true ? "#10B981" : "#F59E0B"
// // // // //             )}
// // // // //           </>
// // // // //         )}

// // // // //         {/* GRADE VERIFICATION */}

// // // // //         <View style={styles.cardDivider} />

// // // // //         <Text style={styles.cardSectionTitle}>
// // // // //           Grade Verification
// // // // //         </Text>

// // // // //         <View style={styles.verificationRow}>
// // // // //           <Icon
// // // // //             name="verified-user"
// // // // //             size={16}
// // // // //             color={getVerificationColor(verificationStatus)}
// // // // //           />

// // // // //           <Text style={styles.informationLabel}>
// // // // //             Status:
// // // // //           </Text>

// // // // //           <View
// // // // //             style={[
// // // // //               styles.verificationBadge,
// // // // //               {
// // // // //                 backgroundColor:
// // // // //                   `${getVerificationColor(verificationStatus)}15`,
// // // // //               },
// // // // //             ]}
// // // // //           >
// // // // //             <Text
// // // // //               style={[
// // // // //                 styles.verificationText,
// // // // //                 {
// // // // //                   color: getVerificationColor(
// // // // //                     verificationStatus
// // // // //                   ),
// // // // //                 },
// // // // //               ]}
// // // // //             >
// // // // //               {verificationStatus}
// // // // //             </Text>
// // // // //           </View>
// // // // //         </View>

// // // // //         {renderDetailRow(
// // // // //           "person",
// // // // //           "Verified By",
// // // // //           course.verified_by ?? course.verifiedBy
// // // // //         )}

// // // // //         {renderDetailRow(
// // // // //           "event",
// // // // //           "Verified Date",
// // // // //           formatDate(
// // // // //             course.verified_date ?? course.verifiedDate
// // // // //           )
// // // // //         )}

// // // // //         {renderDetailRow(
// // // // //           "comment",
// // // // //           "Remarks",
// // // // //           course.verification_remarks ??
// // // // //             course.verificationRemarks
// // // // //         )}
// // // // //       </View>
// // // // //     );
// // // // //   };

// // // // //   // =========================================================
// // // // //   // MAIN UI
// // // // //   // =========================================================

// // // // //   return (
// // // // //     <SafeAreaView style={styles.container}>
// // // // //       <StatusBar
// // // // //         backgroundColor="#FFFFFF"
// // // // //         barStyle="dark-content"
// // // // //       />

// // // // //       {/* HEADER */}

// // // // //       <View style={styles.header}>
// // // // //         <TouchableOpacity
// // // // //           style={styles.iconBtn}
// // // // //           activeOpacity={0.7}
// // // // //           onPress={() => navigation.navigate("TutorDrawer")}
// // // // //         >
// // // // //           <Icon
// // // // //             name="menu"
// // // // //             size={22}
// // // // //             color={PRIMARY}
// // // // //           />
// // // // //         </TouchableOpacity>

// // // // //         <View style={styles.headerCenter}>
// // // // //           <Image
// // // // //             source={require("../../../assets/images/logo.png")}
// // // // //             style={styles.logoImage}
// // // // //             resizeMode="contain"
// // // // //           />

// // // // //           <Text style={styles.logoText}>
// // // // //             House of Tutor
// // // // //           </Text>
// // // // //         </View>

// // // // //         <View style={{ width: 40 }} />
// // // // //       </View>

// // // // //       {/* MAIN CONTENT */}

// // // // //       <View style={styles.content}>
// // // // //         {!showCourses ? (
// // // // //           <>
// // // // //             {/* MY COURSES HEADER */}

// // // // //             <View style={styles.sectionHeader}>
// // // // //               <View>
// // // // //                 <Text style={styles.sectionTitle}>
// // // // //                   My Courses
// // // // //                 </Text>

// // // // //                 <Text style={styles.sectionSubtitle}>
// // // // //                   Subjects you are currently offering
// // // // //                 </Text>
// // // // //               </View>

// // // // //               <View style={styles.countBadge}>
// // // // //                 <Text style={styles.countBadgeText}>
// // // // //                   {totalCourses}
// // // // //                 </Text>
// // // // //               </View>
// // // // //             </View>

// // // // //             {/* MY COURSES LIST */}

// // // // //             <ScrollView
// // // // //               showsVerticalScrollIndicator={false}
// // // // //               contentContainerStyle={styles.scrollList}
// // // // //             >
// // // // //               {loadingMyCourses ? (
// // // // //                 <View style={styles.loadingContainer}>
// // // // //                   <ActivityIndicator
// // // // //                     size="large"
// // // // //                     color={PRIMARY}
// // // // //                   />

// // // // //                   <Text style={styles.loadingText}>
// // // // //                     Loading your courses...
// // // // //                   </Text>
// // // // //                 </View>
// // // // //               ) : myCourses.length > 0 ? (
// // // // //                 myCourses.map((course, index) =>
// // // // //                   renderMyCourseCard(course, index)
// // // // //                 )
// // // // //               ) : (
// // // // //                 <View style={styles.emptyContainer}>
// // // // //                   <View style={styles.emptyIconCircle}>
// // // // //                     <Icon
// // // // //                       name="auto-stories"
// // // // //                       size={40}
// // // // //                       color="#94A3B8"
// // // // //                     />
// // // // //                   </View>

// // // // //                   <Text style={styles.emptyTitle}>
// // // // //                     No Courses Added Yet
// // // // //                   </Text>

// // // // //                   <Text style={styles.emptySubtext}>
// // // // //                     Tap the floating button below to explore
// // // // //                     available subjects and add them to your
// // // // //                     tutor profile.
// // // // //                   </Text>
// // // // //                 </View>
// // // // //               )}
// // // // //             </ScrollView>

// // // // //             {/* FLOATING ADD BUTTON */}

// // // // //             <TouchableOpacity
// // // // //               style={styles.floatingBtn}
// // // // //               activeOpacity={0.85}
// // // // //               onPress={fetchAllCourses}
// // // // //               disabled={loadingCourses}
// // // // //             >
// // // // //               {loadingCourses ? (
// // // // //                 <ActivityIndicator color="#FFFFFF" />
// // // // //               ) : (
// // // // //                 <Icon
// // // // //                   name="add"
// // // // //                   size={28}
// // // // //                   color="#FFFFFF"
// // // // //                 />
// // // // //               )}
// // // // //             </TouchableOpacity>
// // // // //           </>
// // // // //         ) : (
// // // // //           <>
// // // // //             {/* AVAILABLE COURSES HEADER */}

// // // // //             <View style={styles.sectionHeader}>
// // // // //               <View>
// // // // //                 <Text style={styles.sectionTitle}>
// // // // //                   Available Courses
// // // // //                 </Text>

// // // // //                 <Text style={styles.sectionSubtitle}>
// // // // //                   Select a subject to enter your details
// // // // //                 </Text>
// // // // //               </View>

// // // // //               <TouchableOpacity
// // // // //                 style={styles.closeBtn}
// // // // //                 activeOpacity={0.7}
// // // // //                 onPress={() => setShowCourses(false)}
// // // // //               >
// // // // //                 <Icon
// // // // //                   name="close"
// // // // //                   size={20}
// // // // //                   color="#64748B"
// // // // //                 />
// // // // //               </TouchableOpacity>
// // // // //             </View>

// // // // //             {/* AVAILABLE COURSES */}

// // // // //             <ScrollView
// // // // //               showsVerticalScrollIndicator={false}
// // // // //               contentContainerStyle={styles.scrollList}
// // // // //             >
// // // // //               {availableCourses.length > 0 ? (
// // // // //                 availableCourses.map((course, index) => (
// // // // //                   <TouchableOpacity
// // // // //                     key={getCourseId(course) ?? index}
// // // // //                     style={styles.availableCard}
// // // // //                     activeOpacity={0.7}
// // // // //                     onPress={() => openGradeDialog(course)}
// // // // //                   >
// // // // //                     <View style={styles.availableLeft}>
// // // // //                       <View style={styles.availableIconBox}>
// // // // //                         <Icon
// // // // //                           name="add-task"
// // // // //                           size={20}
// // // // //                           color={PRIMARY}
// // // // //                         />
// // // // //                       </View>

// // // // //                       <View style={{ flex: 1 }}>
// // // // //                         <Text
// // // // //                           style={styles.availableName}
// // // // //                           numberOfLines={2}
// // // // //                         >
// // // // //                           {getCourseName(course)}
// // // // //                         </Text>

// // // // //                         {(course.adminSetMinHourlyRate != null ||
// // // // //                           course.admin_set_min_hourly_rate != null) &&
// // // // //                           (
// // // // //                             <Text style={styles.availableRate}>
// // // // //                               Rs.{" "}
// // // // //                               {course.adminSetMinHourlyRate ??
// // // // //                                 course.admin_set_min_hourly_rate}
// // // // //                               {" - "}
// // // // //                               {course.adminSetMaxHourlyRate ??
// // // // //                                 course.admin_set_max_hourly_rate}
// // // // //                               {" / hour"}
// // // // //                             </Text>
// // // // //                           )}
// // // // //                       </View>
// // // // //                     </View>

// // // // //                     <Icon
// // // // //                       name="chevron-right"
// // // // //                       size={22}
// // // // //                       color="#94A3B8"
// // // // //                     />
// // // // //                   </TouchableOpacity>
// // // // //                 ))
// // // // //               ) : (
// // // // //                 <View style={styles.emptyContainer}>
// // // // //                   <View style={styles.emptyIconCircle}>
// // // // //                     <Icon
// // // // //                       name="check-circle-outline"
// // // // //                       size={40}
// // // // //                       color="#10B981"
// // // // //                     />
// // // // //                   </View>

// // // // //                   <Text style={styles.emptyTitle}>
// // // // //                     All Caught Up
// // // // //                   </Text>

// // // // //                   <Text style={styles.emptySubtext}>
// // // // //                     No additional courses are currently available.
// // // // //                   </Text>
// // // // //                 </View>
// // // // //               )}
// // // // //             </ScrollView>
// // // // //           </>
// // // // //         )}
// // // // //       </View>

// // // // //       {/* =====================================================
// // // // //           ADD COURSE MODAL
// // // // //       ====================================================== */}

// // // // //       <Modal
// // // // //         visible={gradeModalVisible}
// // // // //         transparent
// // // // //         animationType="fade"
// // // // //         onRequestClose={() => {
// // // // //           if (!saving) {
// // // // //             setGradeModalVisible(false);
// // // // //           }
// // // // //         }}
// // // // //       >
// // // // //         <View style={styles.modalOverlay}>
// // // // //           <View style={styles.modalCard}>
// // // // //             <ScrollView
// // // // //               showsVerticalScrollIndicator={false}
// // // // //               keyboardShouldPersistTaps="handled"
// // // // //             >
// // // // //               <View style={styles.modalHeader}>
// // // // //                 <Text style={styles.modalTitle}>
// // // // //                   Add Subject Details
// // // // //                 </Text>

// // // // //                 <Text
// // // // //                   style={styles.modalCourseName}
// // // // //                   numberOfLines={2}
// // // // //                 >
// // // // //                   {selectedCourse
// // // // //                     ? getCourseName(selectedCourse)
// // // // //                     : ""}
// // // // //                 </Text>
// // // // //               </View>

// // // // //               {/* GRADE */}

// // // // //               <View style={styles.inputGroup}>
// // // // //                 <Text style={styles.inputLabel}>
// // // // //                   Grade Achieved *
// // // // //                 </Text>

// // // // //                 <View style={styles.inputWrapper}>
// // // // //                   <Icon
// // // // //                     name="workspace-premium"
// // // // //                     size={20}
// // // // //                     color="#64748B"
// // // // //                     style={styles.inputIcon}
// // // // //                   />

// // // // //                   <TextInput
// // // // //                     style={styles.textInput}
// // // // //                     placeholder="e.g. A, B, C, D, F"
// // // // //                     placeholderTextColor="#94A3B8"
// // // // //                     value={grade}
// // // // //                     maxLength={1}
// // // // //                     autoCapitalize="characters"
// // // // //                     onChangeText={setGrade}
// // // // //                   />
// // // // //                 </View>
// // // // //               </View>

// // // // //               {/* INSTITUTE */}

// // // // //               <View style={styles.inputGroup}>
// // // // //                 <Text style={styles.inputLabel}>
// // // // //                   Institute *
// // // // //                 </Text>

// // // // //                 <View style={styles.inputWrapper}>
// // // // //                   <Icon
// // // // //                     name="account-balance"
// // // // //                     size={20}
// // // // //                     color="#64748B"
// // // // //                     style={styles.inputIcon}
// // // // //                   />

// // // // //                   <TextInput
// // // // //                     style={styles.textInput}
// // // // //                     placeholder="e.g. BIIT University"
// // // // //                     placeholderTextColor="#94A3B8"
// // // // //                     value={institute}
// // // // //                     maxLength={150}
// // // // //                     onChangeText={setInstitute}
// // // // //                     autoCapitalize="words"
// // // // //                   />
// // // // //                 </View>
// // // // //               </View>

// // // // //               {/* HOURLY RATE */}

// // // // //               <View style={styles.inputGroup}>
// // // // //                 <Text style={styles.inputLabel}>
// // // // //                   Hourly Rate (PKR) *
// // // // //                 </Text>

// // // // //                 <View style={styles.inputWrapper}>
// // // // //                   <Icon
// // // // //                     name="payments"
// // // // //                     size={20}
// // // // //                     color="#64748B"
// // // // //                     style={styles.inputIcon}
// // // // //                   />

// // // // //                   <TextInput
// // // // //                     style={styles.textInput}
// // // // //                     placeholder="e.g. 1500"
// // // // //                     placeholderTextColor="#94A3B8"
// // // // //                     keyboardType="decimal-pad"
// // // // //                     value={hourlyRate}
// // // // //                     onChangeText={setHourlyRate}
// // // // //                   />
// // // // //                 </View>

// // // // //                 {minRate !== null && maxRate !== null && (
// // // // //                   <View style={styles.rateRangeBox}>
// // // // //                     <Icon
// // // // //                       name="info-outline"
// // // // //                       size={16}
// // // // //                       color="#64748B"
// // // // //                     />

// // // // //                     <Text style={styles.rateRangeText}>
// // // // //                       Allowed rate: Rs. {minRate} - Rs.{" "}
// // // // //                       {maxRate} / hour
// // // // //                     </Text>
// // // // //                   </View>
// // // // //                 )}
// // // // //               </View>

// // // // //               {/* PREVIOUS TEACHER */}

// // // // //               <View style={styles.inputGroup}>
// // // // //                 <Text style={styles.inputLabel}>
// // // // //                   Previous Teacher *
// // // // //                 </Text>

// // // // //                 <View style={styles.inputWrapper}>
// // // // //                   <Icon
// // // // //                     name="person"
// // // // //                     size={20}
// // // // //                     color="#64748B"
// // // // //                     style={styles.inputIcon}
// // // // //                   />

// // // // //                   <TextInput
// // // // //                     style={styles.textInput}
// // // // //                     placeholder="e.g. Sir Munir"
// // // // //                     placeholderTextColor="#94A3B8"
// // // // //                     value={previousTeacher}
// // // // //                     maxLength={150}
// // // // //                     onChangeText={setPreviousTeacher}
// // // // //                     autoCapitalize="words"
// // // // //                   />
// // // // //                 </View>
// // // // //               </View>

// // // // //               {/* STUDY YEAR */}

// // // // //               <View style={styles.inputGroup}>
// // // // //                 <Text style={styles.inputLabel}>
// // // // //                   Study Year (Optional)
// // // // //                 </Text>

// // // // //                 <View style={styles.inputWrapper}>
// // // // //                   <Icon
// // // // //                     name="calendar-today"
// // // // //                     size={20}
// // // // //                     color="#64748B"
// // // // //                     style={styles.inputIcon}
// // // // //                   />

// // // // //                   <TextInput
// // // // //                     style={styles.textInput}
// // // // //                     placeholder="e.g. 2024"
// // // // //                     placeholderTextColor="#94A3B8"
// // // // //                     keyboardType="number-pad"
// // // // //                     value={studyYear}
// // // // //                     maxLength={4}
// // // // //                     onChangeText={setStudyYear}
// // // // //                   />
// // // // //                 </View>
// // // // //               </View>

// // // // //               {/* PROGRAMMING SUBJECT */}

// // // // //               <View style={styles.programmingBox}>
// // // // //                 {renderCheckbox(
// // // // //                   isProgrammingSubject,
// // // // //                   toggleProgrammingSubject,
// // // // //                   "Is this a Programming Subject?"
// // // // //                 )}

// // // // //                 <Text style={styles.programmingHelper}>
// // // // //                   Check this option if the course involves programming.
// // // // //                 </Text>
// // // // //               </View>

// // // // //               {/* CONDITIONAL PROGRAMMING DETAILS */}

// // // // //               {isProgrammingSubject && (
// // // // //                 <View style={styles.programmingDetails}>
// // // // //                   <View style={styles.inputGroup}>
// // // // //                     <Text style={styles.inputLabel}>
// // // // //                       Programming Language *
// // // // //                     </Text>

// // // // //                     <View style={styles.inputWrapper}>
// // // // //                       <Icon
// // // // //                         name="code"
// // // // //                         size={20}
// // // // //                         color="#64748B"
// // // // //                         style={styles.inputIcon}
// // // // //                       />

// // // // //                       <TextInput
// // // // //                         style={styles.textInput}
// // // // //                         placeholder="e.g. Java, C++, Python"
// // // // //                         placeholderTextColor="#94A3B8"
// // // // //                         value={programmingLanguage}
// // // // //                         maxLength={100}
// // // // //                         onChangeText={setProgrammingLanguage}
// // // // //                         autoCapitalize="words"
// // // // //                       />
// // // // //                     </View>

// // // // //                     <Text style={styles.helperText}>
// // // // //                       Enter the exact language name available in the system.
// // // // //                     </Text>
// // // // //                   </View>

// // // // //                   <View style={styles.labBox}>
// // // // //                     <Text style={styles.labTitle}>
// // // // //                       Programming Lab
// // // // //                     </Text>

// // // // //                     {renderCheckbox(
// // // // //                       labCompleted,
// // // // //                       toggleLabCompleted,
// // // // //                       "I have completed / attended the lab"
// // // // //                     )}

// // // // //                     <Text style={styles.programmingHelper}>
// // // // //                       Check this option if you have completed or attended
// // // // //                       the practical lab.
// // // // //                     </Text>
// // // // //                   </View>
// // // // //                 </View>
// // // // //               )}

// // // // //               {/* BUTTONS */}

// // // // //               <View style={styles.modalButtons}>
// // // // //                 <TouchableOpacity
// // // // //                   style={[
// // // // //                     styles.cancelBtn,
// // // // //                     saving && styles.disabledButton,
// // // // //                   ]}
// // // // //                   activeOpacity={0.7}
// // // // //                   disabled={saving}
// // // // //                   onPress={() => setGradeModalVisible(false)}
// // // // //                 >
// // // // //                   <Text style={styles.cancelText}>
// // // // //                     Cancel
// // // // //                   </Text>
// // // // //                 </TouchableOpacity>

// // // // //                 <TouchableOpacity
// // // // //                   style={[
// // // // //                     styles.saveBtn,
// // // // //                     saving && styles.disabledButton,
// // // // //                   ]}
// // // // //                   activeOpacity={0.8}
// // // // //                   disabled={saving}
// // // // //                   onPress={addCourse}
// // // // //                 >
// // // // //                   {saving ? (
// // // // //                     <ActivityIndicator color="#FFFFFF" />
// // // // //                   ) : (
// // // // //                     <Text style={styles.saveText}>
// // // // //                       Save Course
// // // // //                     </Text>
// // // // //                   )}
// // // // //                 </TouchableOpacity>
// // // // //               </View>
// // // // //             </ScrollView>
// // // // //           </View>
// // // // //         </View>
// // // // //       </Modal>

// // // // //       {/* BOTTOM NAVIGATION */}

// // // // //       <View style={styles.bottomNav}>
// // // // //         <TouchableOpacity
// // // // //           style={styles.navItem}
// // // // //           activeOpacity={0.7}
// // // // //           onPress={() => navigation.navigate("TutorHome")}
// // // // //         >
// // // // //           <Icon
// // // // //             name="calendar-month"
// // // // //             size={22}
// // // // //             color="#94A3B8"
// // // // //           />
// // // // //           <Text style={styles.inactiveTab}>
// // // // //             Schedule
// // // // //           </Text>
// // // // //         </TouchableOpacity>

// // // // //         <TouchableOpacity
// // // // //           style={styles.navItem}
// // // // //           activeOpacity={0.7}
// // // // //           onPress={() =>
// // // // //             navigation.navigate("TutorStudentRequest")
// // // // //           }
// // // // //         >
// // // // //           <Icon
// // // // //             name="description"
// // // // //             size={22}
// // // // //             color="#94A3B8"
// // // // //           />
// // // // //           <Text style={styles.inactiveTab}>
// // // // //             Request
// // // // //           </Text>
// // // // //         </TouchableOpacity>

// // // // //         <TouchableOpacity
// // // // //           style={styles.navItem}
// // // // //           activeOpacity={0.7}
// // // // //           onPress={() =>
// // // // //             navigation.navigate("TutorTodayClasses")
// // // // //           }
// // // // //         >
// // // // //           <Icon
// // // // //             name="school"
// // // // //             size={22}
// // // // //             color="#94A3B8"
// // // // //           />
// // // // //           <Text style={styles.inactiveTab}>
// // // // //             Today
// // // // //           </Text>
// // // // //         </TouchableOpacity>

// // // // //         <TouchableOpacity
// // // // //           style={styles.navItem}
// // // // //           activeOpacity={0.7}
// // // // //         >
// // // // //           <Icon
// // // // //             name="add-box"
// // // // //             size={22}
// // // // //             color={PRIMARY}
// // // // //           />
// // // // //           <Text style={styles.activeTab}>
// // // // //             Add
// // // // //           </Text>
// // // // //         </TouchableOpacity>
// // // // //       </View>
// // // // //     </SafeAreaView>
// // // // //   );
// // // // // };

// // // // // export default TutorAddSubject;

// // // // // // =============================================================
// // // // // // STYLES
// // // // // // =============================================================

// // // // // const styles = StyleSheet.create({
// // // // //   container: {
// // // // //     flex: 1,
// // // // //     backgroundColor: "#F8FAFC",
// // // // //   },

// // // // //   // HEADER

// // // // //   header: {
// // // // //     height: 60,
// // // // //     backgroundColor: "#FFFFFF",
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     justifyContent: "space-between",
// // // // //     paddingHorizontal: 16,
// // // // //     borderBottomWidth: 1,
// // // // //     borderBottomColor: "#F1F5F9",
// // // // //     ...Platform.select({
// // // // //       ios: {
// // // // //         shadowColor: "#0F172A",
// // // // //         shadowOffset: { width: 0, height: 2 },
// // // // //         shadowOpacity: 0.04,
// // // // //         shadowRadius: 8,
// // // // //       },
// // // // //       android: {
// // // // //         elevation: 2,
// // // // //       },
// // // // //     }),
// // // // //   },

// // // // //   iconBtn: {
// // // // //     width: 40,
// // // // //     height: 40,
// // // // //     borderRadius: 10,
// // // // //     backgroundColor: "#F1F5F9",
// // // // //     justifyContent: "center",
// // // // //     alignItems: "center",
// // // // //   },

// // // // //   headerCenter: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //   },

// // // // //   logoImage: {
// // // // //     width: 26,
// // // // //     height: 26,
// // // // //     marginRight: 8,
// // // // //   },

// // // // //   logoText: {
// // // // //     fontSize: 16,
// // // // //     fontWeight: "700",
// // // // //     color: PRIMARY,
// // // // //     letterSpacing: -0.3,
// // // // //   },

// // // // //   // CONTENT

// // // // //   content: {
// // // // //     flex: 1,
// // // // //     paddingHorizontal: 16,
// // // // //     paddingTop: 16,
// // // // //   },

// // // // //   sectionHeader: {
// // // // //     flexDirection: "row",
// // // // //     justifyContent: "space-between",
// // // // //     alignItems: "center",
// // // // //     marginBottom: 16,
// // // // //   },

// // // // //   sectionTitle: {
// // // // //     fontSize: 18,
// // // // //     fontWeight: "700",
// // // // //     color: "#0F172A",
// // // // //     letterSpacing: -0.3,
// // // // //   },

// // // // //   sectionSubtitle: {
// // // // //     fontSize: 12,
// // // // //     color: "#64748B",
// // // // //     marginTop: 2,
// // // // //   },

// // // // //   countBadge: {
// // // // //     backgroundColor: "#EEF2FF",
// // // // //     paddingHorizontal: 10,
// // // // //     paddingVertical: 4,
// // // // //     borderRadius: 12,
// // // // //   },

// // // // //   countBadgeText: {
// // // // //     fontSize: 12,
// // // // //     fontWeight: "700",
// // // // //     color: PRIMARY,
// // // // //   },

// // // // //   closeBtn: {
// // // // //     width: 36,
// // // // //     height: 36,
// // // // //     borderRadius: 18,
// // // // //     backgroundColor: "#F1F5F9",
// // // // //     justifyContent: "center",
// // // // //     alignItems: "center",
// // // // //   },

// // // // //   scrollList: {
// // // // //     paddingBottom: 100,
// // // // //   },

// // // // //   loadingContainer: {
// // // // //     paddingVertical: 50,
// // // // //     alignItems: "center",
// // // // //   },

// // // // //   loadingText: {
// // // // //     color: "#64748B",
// // // // //     marginTop: 10,
// // // // //     fontSize: 13,
// // // // //   },

// // // // //   // COURSE CARD

// // // // //   courseCard: {
// // // // //     backgroundColor: "#FFFFFF",
// // // // //     borderRadius: 16,
// // // // //     padding: 16,
// // // // //     marginBottom: 12,
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#E2E8F0",
// // // // //     ...Platform.select({
// // // // //       ios: {
// // // // //         shadowColor: "#0F172A",
// // // // //         shadowOffset: { width: 0, height: 2 },
// // // // //         shadowOpacity: 0.03,
// // // // //         shadowRadius: 8,
// // // // //       },
// // // // //       android: {
// // // // //         elevation: 1,
// // // // //       },
// // // // //     }),
// // // // //   },

// // // // //   cardHeader: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //   },

// // // // //   courseIconBox: {
// // // // //     width: 42,
// // // // //     height: 42,
// // // // //     borderRadius: 12,
// // // // //     backgroundColor: "#EEF2FF",
// // // // //     justifyContent: "center",
// // // // //     alignItems: "center",
// // // // //     marginRight: 12,
// // // // //   },

// // // // //   courseInfo: {
// // // // //     flex: 1,
// // // // //   },

// // // // //   courseName: {
// // // // //     fontSize: 15,
// // // // //     fontWeight: "700",
// // // // //     color: "#0F172A",
// // // // //     marginBottom: 4,
// // // // //   },

// // // // //   courseIdText: {
// // // // //     fontSize: 11,
// // // // //     color: "#94A3B8",
// // // // //   },

// // // // //   gradeBadge: {
// // // // //     paddingHorizontal: 10,
// // // // //     paddingVertical: 6,
// // // // //     borderRadius: 8,
// // // // //     marginLeft: 8,
// // // // //   },

// // // // //   gradeText: {
// // // // //     fontSize: 12,
// // // // //     fontWeight: "700",
// // // // //   },

// // // // //   cardDivider: {
// // // // //     height: 1,
// // // // //     backgroundColor: "#E2E8F0",
// // // // //     marginVertical: 13,
// // // // //   },

// // // // //   cardSectionTitle: {
// // // // //     fontSize: 12,
// // // // //     fontWeight: "700",
// // // // //     color: "#334155",
// // // // //     marginBottom: 9,
// // // // //     textTransform: "uppercase",
// // // // //     letterSpacing: 0.4,
// // // // //   },

// // // // //   informationRow: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "flex-start",
// // // // //     marginBottom: 8,
// // // // //   },

// // // // //   informationLabel: {
// // // // //     fontSize: 12,
// // // // //     fontWeight: "600",
// // // // //     color: "#475569",
// // // // //     marginLeft: 6,
// // // // //     marginRight: 5,
// // // // //   },

// // // // //   informationValue: {
// // // // //     flex: 1,
// // // // //     fontSize: 12,
// // // // //     color: "#64748B",
// // // // //     lineHeight: 17,
// // // // //   },

// // // // //   verificationRow: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     marginBottom: 9,
// // // // //   },

// // // // //   verificationBadge: {
// // // // //     paddingHorizontal: 9,
// // // // //     paddingVertical: 4,
// // // // //     borderRadius: 7,
// // // // //     marginLeft: 5,
// // // // //   },

// // // // //   verificationText: {
// // // // //     fontSize: 11,
// // // // //     fontWeight: "700",
// // // // //     textTransform: "capitalize",
// // // // //   },

// // // // //   // AVAILABLE COURSE

// // // // //   availableCard: {
// // // // //     backgroundColor: "#FFFFFF",
// // // // //     borderRadius: 14,
// // // // //     padding: 16,
// // // // //     marginBottom: 10,
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#E2E8F0",
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     justifyContent: "space-between",
// // // // //   },

// // // // //   availableLeft: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     flex: 1,
// // // // //     marginRight: 10,
// // // // //   },

// // // // //   availableIconBox: {
// // // // //     width: 36,
// // // // //     height: 36,
// // // // //     borderRadius: 10,
// // // // //     backgroundColor: "#EEF2FF",
// // // // //     justifyContent: "center",
// // // // //     alignItems: "center",
// // // // //     marginRight: 12,
// // // // //   },

// // // // //   availableName: {
// // // // //     fontSize: 14,
// // // // //     fontWeight: "600",
// // // // //     color: "#1E293B",
// // // // //     flex: 1,
// // // // //   },

// // // // //   availableRate: {
// // // // //     fontSize: 11,
// // // // //     color: "#64748B",
// // // // //     marginTop: 4,
// // // // //   },

// // // // //   // EMPTY

// // // // //   emptyContainer: {
// // // // //     alignItems: "center",
// // // // //     justifyContent: "center",
// // // // //     paddingVertical: 48,
// // // // //     paddingHorizontal: 24,
// // // // //   },

// // // // //   emptyIconCircle: {
// // // // //     width: 72,
// // // // //     height: 72,
// // // // //     borderRadius: 36,
// // // // //     backgroundColor: "#F1F5F9",
// // // // //     justifyContent: "center",
// // // // //     alignItems: "center",
// // // // //     marginBottom: 16,
// // // // //   },

// // // // //   emptyTitle: {
// // // // //     fontSize: 16,
// // // // //     fontWeight: "700",
// // // // //     color: "#0F172A",
// // // // //     marginBottom: 6,
// // // // //   },

// // // // //   emptySubtext: {
// // // // //     fontSize: 13,
// // // // //     color: "#64748B",
// // // // //     textAlign: "center",
// // // // //     lineHeight: 18,
// // // // //   },

// // // // //   // FLOATING BUTTON

// // // // //   floatingBtn: {
// // // // //     position: "absolute",
// // // // //     right: 20,
// // // // //     bottom: 80,
// // // // //     width: 56,
// // // // //     height: 56,
// // // // //     borderRadius: 28,
// // // // //     backgroundColor: PRIMARY,
// // // // //     justifyContent: "center",
// // // // //     alignItems: "center",
// // // // //     ...Platform.select({
// // // // //       ios: {
// // // // //         shadowColor: PRIMARY,
// // // // //         shadowOffset: { width: 0, height: 6 },
// // // // //         shadowOpacity: 0.35,
// // // // //         shadowRadius: 10,
// // // // //       },
// // // // //       android: {
// // // // //         elevation: 6,
// // // // //       },
// // // // //     }),
// // // // //   },

// // // // //   // MODAL

// // // // //   modalOverlay: {
// // // // //     flex: 1,
// // // // //     backgroundColor: "rgba(15, 23, 42, 0.6)",
// // // // //     justifyContent: "center",
// // // // //     alignItems: "center",
// // // // //     padding: 20,
// // // // //   },

// // // // //   modalCard: {
// // // // //     width: "100%",
// // // // //     maxHeight: "90%",
// // // // //     backgroundColor: "#FFFFFF",
// // // // //     borderRadius: 20,
// // // // //     padding: 24,
// // // // //     ...Platform.select({
// // // // //       ios: {
// // // // //         shadowColor: "#0F172A",
// // // // //         shadowOffset: { width: 0, height: 10 },
// // // // //         shadowOpacity: 0.15,
// // // // //         shadowRadius: 20,
// // // // //       },
// // // // //       android: {
// // // // //         elevation: 8,
// // // // //       },
// // // // //     }),
// // // // //   },

// // // // //   modalHeader: {
// // // // //     marginBottom: 20,
// // // // //   },

// // // // //   modalTitle: {
// // // // //     fontSize: 18,
// // // // //     fontWeight: "700",
// // // // //     color: "#0F172A",
// // // // //   },

// // // // //   modalCourseName: {
// // // // //     fontSize: 14,
// // // // //     color: PRIMARY,
// // // // //     fontWeight: "600",
// // // // //     marginTop: 4,
// // // // //   },

// // // // //   // INPUTS

// // // // //   inputGroup: {
// // // // //     marginBottom: 16,
// // // // //   },

// // // // //   inputLabel: {
// // // // //     fontSize: 12,
// // // // //     fontWeight: "600",
// // // // //     color: "#475569",
// // // // //     marginBottom: 6,
// // // // //     textTransform: "uppercase",
// // // // //     letterSpacing: 0.4,
// // // // //   },

// // // // //   inputWrapper: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     backgroundColor: "#F8FAFC",
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#E2E8F0",
// // // // //     borderRadius: 12,
// // // // //     paddingHorizontal: 12,
// // // // //     minHeight: 48,
// // // // //   },

// // // // //   inputIcon: {
// // // // //     marginRight: 8,
// // // // //   },

// // // // //   textInput: {
// // // // //     flex: 1,
// // // // //     fontSize: 15,
// // // // //     color: "#0F172A",
// // // // //     fontWeight: "600",
// // // // //     paddingVertical: 10,
// // // // //   },

// // // // //   helperText: {
// // // // //     fontSize: 11,
// // // // //     color: "#94A3B8",
// // // // //     marginTop: 5,
// // // // //     lineHeight: 16,
// // // // //   },

// // // // //   // RATE RANGE

// // // // //   rateRangeBox: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     backgroundColor: "#F1F5F9",
// // // // //     borderRadius: 8,
// // // // //     paddingHorizontal: 10,
// // // // //     paddingVertical: 8,
// // // // //     marginTop: 7,
// // // // //   },

// // // // //   rateRangeText: {
// // // // //     fontSize: 11,
// // // // //     color: "#64748B",
// // // // //     marginLeft: 6,
// // // // //     fontWeight: "500",
// // // // //     flex: 1,
// // // // //   },

// // // // //   // PROGRAMMING

// // // // //   programmingBox: {
// // // // //     backgroundColor: "#F8FAFC",
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#E2E8F0",
// // // // //     borderRadius: 12,
// // // // //     padding: 12,
// // // // //     marginBottom: 16,
// // // // //   },

// // // // //   programmingDetails: {
// // // // //     backgroundColor: "#F8FAFC",
// // // // //     borderRadius: 12,
// // // // //     padding: 12,
// // // // //     marginBottom: 12,
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#DCEAE7",
// // // // //   },

// // // // //   checkboxRow: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     minHeight: 36,
// // // // //   },

// // // // //   checkboxText: {
// // // // //     fontSize: 13,
// // // // //     fontWeight: "600",
// // // // //     color: "#334155",
// // // // //     marginLeft: 9,
// // // // //     flex: 1,
// // // // //   },

// // // // //   programmingHelper: {
// // // // //     fontSize: 11,
// // // // //     color: "#94A3B8",
// // // // //     marginLeft: 34,
// // // // //     marginTop: 3,
// // // // //     lineHeight: 16,
// // // // //   },

// // // // //   labBox: {
// // // // //     backgroundColor: "#FFFFFF",
// // // // //     borderRadius: 10,
// // // // //     padding: 10,
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#E2E8F0",
// // // // //   },

// // // // //   labTitle: {
// // // // //     fontSize: 12,
// // // // //     fontWeight: "700",
// // // // //     color: "#475569",
// // // // //     marginBottom: 6,
// // // // //     textTransform: "uppercase",
// // // // //   },

// // // // //   // MODAL BUTTONS

// // // // //   modalButtons: {
// // // // //     flexDirection: "row",
// // // // //     marginTop: 8,
// // // // //     marginBottom: 5,
// // // // //   },

// // // // //   cancelBtn: {
// // // // //     flex: 1,
// // // // //     height: 48,
// // // // //     borderRadius: 12,
// // // // //     backgroundColor: "#F1F5F9",
// // // // //     justifyContent: "center",
// // // // //     alignItems: "center",
// // // // //     marginRight: 6,
// // // // //   },

// // // // //   saveBtn: {
// // // // //     flex: 1,
// // // // //     height: 48,
// // // // //     borderRadius: 12,
// // // // //     backgroundColor: PRIMARY,
// // // // //     justifyContent: "center",
// // // // //     alignItems: "center",
// // // // //     marginLeft: 6,
// // // // //   },

// // // // //   disabledButton: {
// // // // //     opacity: 0.6,
// // // // //   },

// // // // //   cancelText: {
// // // // //     fontSize: 14,
// // // // //     fontWeight: "600",
// // // // //     color: "#64748B",
// // // // //   },

// // // // //   saveText: {
// // // // //     fontSize: 14,
// // // // //     fontWeight: "700",
// // // // //     color: "#FFFFFF",
// // // // //   },

// // // // //   // BOTTOM NAVIGATION

// // // // //   bottomNav: {
// // // // //     flexDirection: "row",
// // // // //     height: 60,
// // // // //     backgroundColor: "#FFFFFF",
// // // // //     borderTopWidth: 1,
// // // // //     borderTopColor: "#F1F5F9",
// // // // //     position: "absolute",
// // // // //     bottom: 0,
// // // // //     left: 0,
// // // // //     right: 0,
// // // // //   },

// // // // //   navItem: {
// // // // //     flex: 1,
// // // // //     justifyContent: "center",
// // // // //     alignItems: "center",
// // // // //   },

// // // // //   inactiveTab: {
// // // // //     fontSize: 11,
// // // // //     fontWeight: "500",
// // // // //     color: "#94A3B8",
// // // // //     marginTop: 2,
// // // // //   },

// // // // //   activeTab: {
// // // // //     fontSize: 11,
// // // // //     fontWeight: "700",
// // // // //     color: PRIMARY,
// // // // //     marginTop: 2,
// // // // //   },
// // // // // });


















// // // // // import React, { useEffect, useState } from "react";
// // // // // import {
// // // // //   View,
// // // // //   Text,
// // // // //   StyleSheet,
// // // // //   SafeAreaView,
// // // // //   TouchableOpacity,
// // // // //   Image,
// // // // //   ScrollView,
// // // // //   Alert,
// // // // //   Modal,
// // // // //   TextInput,
// // // // //   StatusBar,
// // // // //   Platform,
// // // // // } from "react-native";

// // // // // import Icon from "react-native-vector-icons/MaterialIcons";
// // // // // import AsyncStorage from "@react-native-async-storage/async-storage";
// // // // // import colors from "../utils/colors";
// // // // // import { BASE_URL } from "../../config/api";

// // // // // const TutorAddSubject = ({ navigation }) => {
// // // // //   const [myCourses, setMyCourses] = useState([]);
// // // // //   const [availableCourses, setAvailableCourses] = useState([]);
// // // // //   const [showCourses, setShowCourses] = useState(false);

// // // // //   const [gradeModalVisible, setGradeModalVisible] = useState(false);

// // // // //   const [selectedCourse, setSelectedCourse] = useState(null);

// // // // //   const [grade, setGrade] = useState("");
// // // // //   const [institute, setInstitute] = useState("");
// // // // //   const [hourlyRate, setHourlyRate] = useState("");

// // // // //   // Admin minimum and maximum rate
// // // // //   const [minRate, setMinRate] = useState(null);
// // // // //   const [maxRate, setMaxRate] = useState(null);

// // // // //   useEffect(() => {
// // // // //     fetchMyCourses();
// // // // //   }, []);

// // // // //   // =========================================================
// // // // //   // GET MY COURSES
// // // // //   // =========================================================
// // // // //   const fetchMyCourses = async () => {
// // // // //     try {
// // // // //       const token = await AsyncStorage.getItem("token");

// // // // //       const res = await fetch(`${BASE_URL}/Tutor/my-courses`, {
// // // // //         headers: {
// // // // //           Authorization: `Bearer ${token}`,
// // // // //         },
// // // // //       });

// // // // //       const data = await res.json();

// // // // //       if (res.ok) {
// // // // //         setMyCourses(Array.isArray(data) ? data : []);
// // // // //       } else {
// // // // //         console.log("My Courses Error:", data);
// // // // //       }
// // // // //     } catch (e) {
// // // // //       console.log("Fetch My Courses Error:", e);
// // // // //     }
// // // // //   };

// // // // //   // =========================================================
// // // // //   // GET ALL COURSES
// // // // //   // =========================================================
// // // // //   const fetchAllCourses = async () => {
// // // // //     try {
// // // // //       const token = await AsyncStorage.getItem("token");

// // // // //       const res = await fetch(`${BASE_URL}/Tutor/all-courses`, {
// // // // //         headers: {
// // // // //           Authorization: `Bearer ${token}`,
// // // // //         },
// // // // //       });

// // // // //       const data = await res.json();

// // // // //       if (res.ok) {
// // // // //         setAvailableCourses(Array.isArray(data) ? data : []);
// // // // //         setShowCourses(true);
// // // // //       } else {
// // // // //         console.log("All Courses Error:", data);

// // // // //         Alert.alert(
// // // // //           "Error",
// // // // //           data.message || "Unable to load available courses."
// // // // //         );
// // // // //       }
// // // // //     } catch (e) {
// // // // //       console.log("Fetch All Courses Error:", e);

// // // // //       Alert.alert(
// // // // //         "Error",
// // // // //         "Unable to connect to the server."
// // // // //       );
// // // // //     }
// // // // //   };

// // // // //   // =========================================================
// // // // //   // OPEN GRADE / INSTITUTE / RATE DIALOG
// // // // //   // =========================================================
// // // // //   const openGradeDialog = (course) => {
// // // // //     setSelectedCourse(course);

// // // // //     setGrade("");
// // // // //     setInstitute("");
// // // // //     setHourlyRate("");

// // // // //     // ---------------------------------------------------------
// // // // //     // Get Admin Min / Max Rate if available from API
// // // // //     // ---------------------------------------------------------
// // // // //     const courseMinRate =
// // // // //       course?.adminSetMinHourlyRate ??
// // // // //       course?.admin_set_min_hourly_rate ??
// // // // //       course?.minRate ??
// // // // //       course?.min_rate ??
// // // // //       null;

// // // // //     const courseMaxRate =
// // // // //       course?.adminSetMaxHourlyRate ??
// // // // //       course?.admin_set_max_hourly_rate ??
// // // // //       course?.maxRate ??
// // // // //       course?.max_rate ??
// // // // //       null;

// // // // //     setMinRate(
// // // // //       courseMinRate !== null
// // // // //         ? Number(courseMinRate)
// // // // //         : null
// // // // //     );

// // // // //     setMaxRate(
// // // // //       courseMaxRate !== null
// // // // //         ? Number(courseMaxRate)
// // // // //         : null
// // // // //     );

// // // // //     setGradeModalVisible(true);
// // // // //   };

// // // // //   // =========================================================
// // // // //   // ADD COURSE
// // // // //   // =========================================================
// // // // //   const addCourse = async () => {
// // // // //     if (!selectedCourse) {
// // // // //       Alert.alert("Error", "Please select a course.");
// // // // //       return;
// // // // //     }

// // // // //     // ---------------------------------------------------------
// // // // //     // Grade
// // // // //     // ---------------------------------------------------------
// // // // //     const enteredGrade = grade.trim().toUpperCase();

// // // // //     if (!["A", "B", "C", "D", "F"].includes(enteredGrade)) {
// // // // //       Alert.alert(
// // // // //         "Invalid Grade",
// // // // //         "Please enter A, B, C, D or F."
// // // // //       );
// // // // //       return;
// // // // //     }

// // // // //     // ---------------------------------------------------------
// // // // //     // Institute
// // // // //     // Backend requires Institute
// // // // //     // ---------------------------------------------------------
// // // // //     const enteredInstitute = institute.trim();

// // // // //     if (!enteredInstitute) {
// // // // //       Alert.alert(
// // // // //         "Institute Required",
// // // // //         "Please enter the institute from which you learned this course."
// // // // //       );
// // // // //       return;
// // // // //     }

// // // // //     if (enteredInstitute.length > 150) {
// // // // //       Alert.alert(
// // // // //         "Invalid Institute",
// // // // //         "Institute name cannot be more than 150 characters."
// // // // //       );
// // // // //       return;
// // // // //     }

// // // // //     // ---------------------------------------------------------
// // // // //     // Hourly Rate
// // // // //     // ---------------------------------------------------------
// // // // //     const rate = parseFloat(hourlyRate);

// // // // //     if (isNaN(rate) || rate <= 0) {
// // // // //       Alert.alert(
// // // // //         "Invalid Hourly Rate",
// // // // //         "Please enter a valid hourly rate."
// // // // //       );
// // // // //       return;
// // // // //     }

// // // // //     // ---------------------------------------------------------
// // // // //     // Local Min / Max validation
// // // // //     // This is an extra frontend check.
// // // // //     // Backend also validates this.
// // // // //     // ---------------------------------------------------------
// // // // //     if (
// // // // //       minRate !== null &&
// // // // //       maxRate !== null &&
// // // // //       (rate < minRate || rate > maxRate)
// // // // //     ) {
// // // // //       Alert.alert(
// // // // //         "Invalid Hourly Rate",
// // // // //         `You can set hourly rate between Rs. ${minRate} and Rs. ${maxRate} for ${selectedCourse.course_name}.`
// // // // //       );
// // // // //       return;
// // // // //     }

// // // // //     try {
// // // // //       const token = await AsyncStorage.getItem("token");

// // // // //       // -------------------------------------------------------
// // // // //       // Exact backend request structure
// // // // //       // -------------------------------------------------------
// // // // //       const requestBody = {
// // // // //         courses: [
// // // // //           {
// // // // //             courseId: selectedCourse.course_id,
// // // // //             grade: enteredGrade,
// // // // //             institute: enteredInstitute,
// // // // //             hourlyRate: rate,
// // // // //           },
// // // // //         ],
// // // // //       };

// // // // //       console.log(
// // // // //         "Add Course Request:",
// // // // //         JSON.stringify(requestBody, null, 2)
// // // // //       );

// // // // //       const res = await fetch(`${BASE_URL}/Tutor/add-courses`, {
// // // // //         method: "POST",

// // // // //         headers: {
// // // // //           "Content-Type": "application/json",
// // // // //           Authorization: `Bearer ${token}`,
// // // // //         },

// // // // //         body: JSON.stringify(requestBody),
// // // // //       });

// // // // //       const data = await res.json();

// // // // //       console.log("Add Course Response:", data);

// // // // //       if (res.ok) {
// // // // //         Alert.alert(
// // // // //           "Success",
// // // // //           `${selectedCourse.course_name} added successfully.`
// // // // //         );

// // // // //         // Close modal
// // // // //         setGradeModalVisible(false);

// // // // //         // Clear fields
// // // // //         setSelectedCourse(null);
// // // // //         setGrade("");
// // // // //         setInstitute("");
// // // // //         setHourlyRate("");
// // // // //         setMinRate(null);
// // // // //         setMaxRate(null);

// // // // //         // Refresh courses
// // // // //         await fetchMyCourses();

// // // // //         // Refresh available courses
// // // // //         await fetchAllCourses();
// // // // //       } else {
// // // // //         // -----------------------------------------------------
// // // // //         // Backend hourly rate validation
// // // // //         // -----------------------------------------------------
// // // // //         if (
// // // // //           data?.minRate !== undefined &&
// // // // //           data?.maxRate !== undefined
// // // // //         ) {
// // // // //           Alert.alert(
// // // // //             "Invalid Hourly Rate",
// // // // //             data.message ||
// // // // //               `You can set hourly rate between Rs. ${data.minRate} and Rs. ${data.maxRate}.`
// // // // //           );
// // // // //         } else {
// // // // //           Alert.alert(
// // // // //             "Error",
// // // // //             data.message || "Unable to add course."
// // // // //           );
// // // // //         }
// // // // //       }
// // // // //     } catch (e) {
// // // // //       console.log("Add Course Error:", e);

// // // // //       Alert.alert(
// // // // //         "Error",
// // // // //         "Something went wrong while adding the course."
// // // // //       );
// // // // //     }
// // // // //   };

// // // // //   // =========================================================
// // // // //   // GET GRADE COLOR
// // // // //   // =========================================================
// // // // //   const getGradeColor = (g) => {
// // // // //     switch (g) {
// // // // //       case "A":
// // // // //         return "#10B981";

// // // // //       case "B":
// // // // //         return "#3B82F6";

// // // // //       case "C":
// // // // //         return "#F59E0B";

// // // // //       case "D":
// // // // //         return "#EF4444";

// // // // //       default:
// // // // //         return "#64748B";
// // // // //     }
// // // // //   };

// // // // //   return (
// // // // //     <SafeAreaView style={styles.container}>
// // // // //       <StatusBar
// // // // //         backgroundColor="#FFFFFF"
// // // // //         barStyle="dark-content"
// // // // //       />

// // // // //       {/* =====================================================
// // // // //           HEADER
// // // // //       ====================================================== */}
// // // // //       <View style={styles.header}>
// // // // //         <TouchableOpacity
// // // // //           style={styles.iconBtn}
// // // // //           activeOpacity={0.7}
// // // // //           onPress={() => navigation.navigate("TutorDrawer")}
// // // // //         >
// // // // //           <Icon
// // // // //             name="menu"
// // // // //             size={22}
// // // // //             color={colors.primary || "#4F46E5"}
// // // // //           />
// // // // //         </TouchableOpacity>

// // // // //         <View style={styles.headerCenter}>
// // // // //           <Image
// // // // //             source={require("../../../assets/images/logo.png")}
// // // // //             style={styles.logoImage}
// // // // //             resizeMode="contain"
// // // // //           />

// // // // //           <Text style={styles.logoText}>
// // // // //             House of Tutor
// // // // //           </Text>
// // // // //         </View>

// // // // //         <View style={{ width: 40 }} />
// // // // //       </View>

// // // // //       {/* =====================================================
// // // // //           MAIN CONTENT
// // // // //       ====================================================== */}
// // // // //       <View style={styles.content}>
// // // // //         {!showCourses ? (
// // // // //           <>
// // // // //             {/* MY COURSES HEADER */}
// // // // //             <View style={styles.sectionHeader}>
// // // // //               <View>
// // // // //                 <Text style={styles.sectionTitle}>
// // // // //                   My Courses
// // // // //                 </Text>

// // // // //                 <Text style={styles.sectionSubtitle}>
// // // // //                   Subjects you are currently offering
// // // // //                 </Text>
// // // // //               </View>

// // // // //               <View style={styles.countBadge}>
// // // // //                 <Text style={styles.countBadgeText}>
// // // // //                   {myCourses.length}
// // // // //                 </Text>
// // // // //               </View>
// // // // //             </View>

// // // // //             {/* MY COURSES */}
// // // // //             <ScrollView
// // // // //               showsVerticalScrollIndicator={false}
// // // // //               contentContainerStyle={styles.scrollList}
// // // // //             >
// // // // //               {myCourses.length > 0 ? (
// // // // //                 myCourses.map((course, index) => (
// // // // //                   <View
// // // // //                     key={index}
// // // // //                     style={styles.courseCard}
// // // // //                   >
// // // // //                     <View style={styles.cardHeader}>
// // // // //                       <View style={styles.courseIconBox}>
// // // // //                         <Icon
// // // // //                           name="menu-book"
// // // // //                           size={20}
// // // // //                           color={
// // // // //                             colors.primary || "#4F46E5"
// // // // //                           }
// // // // //                         />
// // // // //                       </View>

// // // // //                       <View style={styles.courseInfo}>
// // // // //                         <Text
// // // // //                           style={styles.courseName}
// // // // //                           numberOfLines={1}
// // // // //                         >
// // // // //                           {course.course_name ||
// // // // //                             course.courseTitle ||
// // // // //                             "Course"}
// // // // //                         </Text>

// // // // //                         {/* INSTITUTE */}
// // // // //                         <View style={styles.detailRow}>
// // // // //                           <Icon
// // // // //                             name="account-balance"
// // // // //                             size={14}
// // // // //                             color="#64748B"
// // // // //                           />

// // // // //                           <Text
// // // // //                             style={styles.detailText}
// // // // //                             numberOfLines={1}
// // // // //                           >
// // // // //                             {course.institute ||
// // // // //                               "Institute not available"}
// // // // //                           </Text>
// // // // //                         </View>

// // // // //                         {/* RATE */}
// // // // //                         <View style={styles.rateRow}>
// // // // //                           <Icon
// // // // //                             name="payments"
// // // // //                             size={14}
// // // // //                             color="#10B981"
// // // // //                           />

// // // // //                           <Text style={styles.rateText}>
// // // // //                             Rs.{" "}
// // // // //                             {course.hourly_rate ??
// // // // //                               course.hourlyRate ??
// // // // //                               0}

// // // // //                             <Text style={styles.rateUnit}>
// // // // //                               {" "}
// // // // //                               / hour
// // // // //                             </Text>
// // // // //                           </Text>
// // // // //                         </View>
// // // // //                       </View>

// // // // //                       {/* GRADE */}
// // // // //                       <View
// // // // //                         style={[
// // // // //                           styles.gradeBadge,
// // // // //                           {
// // // // //                             backgroundColor: `${getGradeColor(
// // // // //                               course.grade
// // // // //                             )}15`,
// // // // //                           },
// // // // //                         ]}
// // // // //                       >
// // // // //                         <Text
// // // // //                           style={[
// // // // //                             styles.gradeText,
// // // // //                             {
// // // // //                               color: getGradeColor(
// // // // //                                 course.grade
// // // // //                               ),
// // // // //                             },
// // // // //                           ]}
// // // // //                         >
// // // // //                           Grade {course.grade}
// // // // //                         </Text>
// // // // //                       </View>
// // // // //                     </View>
// // // // //                   </View>
// // // // //                 ))
// // // // //               ) : (
// // // // //                 <View style={styles.emptyContainer}>
// // // // //                   <View style={styles.emptyIconCircle}>
// // // // //                     <Icon
// // // // //                       name="auto-stories"
// // // // //                       size={40}
// // // // //                       color="#94A3B8"
// // // // //                     />
// // // // //                   </View>

// // // // //                   <Text style={styles.emptyTitle}>
// // // // //                     No Courses Added Yet
// // // // //                   </Text>

// // // // //                   <Text style={styles.emptySubtext}>
// // // // //                     Tap the floating button below to
// // // // //                     explore available subjects and add
// // // // //                     them to your tutor profile.
// // // // //                   </Text>
// // // // //                 </View>
// // // // //               )}
// // // // //             </ScrollView>

// // // // //             {/* FLOATING ADD BUTTON */}
// // // // //             <TouchableOpacity
// // // // //               style={styles.floatingBtn}
// // // // //               activeOpacity={0.85}
// // // // //               onPress={fetchAllCourses}
// // // // //             >
// // // // //               <Icon
// // // // //                 name="add"
// // // // //                 size={28}
// // // // //                 color="#FFFFFF"
// // // // //               />
// // // // //             </TouchableOpacity>
// // // // //           </>
// // // // //         ) : (
// // // // //           <>
// // // // //             {/* AVAILABLE COURSES HEADER */}
// // // // //             <View style={styles.sectionHeader}>
// // // // //               <View>
// // // // //                 <Text style={styles.sectionTitle}>
// // // // //                   Available Courses
// // // // //                 </Text>

// // // // //                 <Text style={styles.sectionSubtitle}>
// // // // //                   Select a subject to configure grade,
// // // // //                   institute & rate
// // // // //                 </Text>
// // // // //               </View>

// // // // //               <TouchableOpacity
// // // // //                 style={styles.closeBtn}
// // // // //                 activeOpacity={0.7}
// // // // //                 onPress={() => setShowCourses(false)}
// // // // //               >
// // // // //                 <Icon
// // // // //                   name="close"
// // // // //                   size={20}
// // // // //                   color="#64748B"
// // // // //                 />
// // // // //               </TouchableOpacity>
// // // // //             </View>

// // // // //             {/* AVAILABLE COURSES */}
// // // // //             <ScrollView
// // // // //               showsVerticalScrollIndicator={false}
// // // // //               contentContainerStyle={styles.scrollList}
// // // // //             >
// // // // //               {availableCourses.length > 0 ? (
// // // // //                 availableCourses.map((course, index) => (
// // // // //                   <TouchableOpacity
// // // // //                     key={index}
// // // // //                     style={styles.availableCard}
// // // // //                     activeOpacity={0.7}
// // // // //                     onPress={() =>
// // // // //                       openGradeDialog(course)
// // // // //                     }
// // // // //                   >
// // // // //                     <View style={styles.availableLeft}>
// // // // //                       <View
// // // // //                         style={styles.availableIconBox}
// // // // //                       >
// // // // //                         <Icon
// // // // //                           name="add-task"
// // // // //                           size={20}
// // // // //                           color={
// // // // //                             colors.primary || "#4F46E5"
// // // // //                           }
// // // // //                         />
// // // // //                       </View>

// // // // //                       <Text
// // // // //                         style={styles.availableName}
// // // // //                         numberOfLines={2}
// // // // //                       >
// // // // //                         {course.course_name ||
// // // // //                           course.courseTitle ||
// // // // //                           "Course"}
// // // // //                       </Text>
// // // // //                     </View>

// // // // //                     <Icon
// // // // //                       name="chevron-right"
// // // // //                       size={22}
// // // // //                       color="#94A3B8"
// // // // //                     />
// // // // //                   </TouchableOpacity>
// // // // //                 ))
// // // // //               ) : (
// // // // //                 <View style={styles.emptyContainer}>
// // // // //                   <View style={styles.emptyIconCircle}>
// // // // //                     <Icon
// // // // //                       name="check-circle-outline"
// // // // //                       size={40}
// // // // //                       color="#10B981"
// // // // //                     />
// // // // //                   </View>

// // // // //                   <Text style={styles.emptyTitle}>
// // // // //                     All Caught Up
// // // // //                   </Text>

// // // // //                   <Text style={styles.emptySubtext}>
// // // // //                     No additional courses are currently
// // // // //                     available to add.
// // // // //                   </Text>
// // // // //                 </View>
// // // // //               )}
// // // // //             </ScrollView>
// // // // //           </>
// // // // //         )}
// // // // //       </View>

// // // // //       {/* =====================================================
// // // // //           ADD COURSE MODAL
// // // // //       ====================================================== */}
// // // // //       <Modal
// // // // //         visible={gradeModalVisible}
// // // // //         transparent
// // // // //         animationType="fade"
// // // // //         onRequestClose={() =>
// // // // //           setGradeModalVisible(false)
// // // // //         }
// // // // //       >
// // // // //         <View style={styles.modalOverlay}>
// // // // //           <View style={styles.modalCard}>
// // // // //             <ScrollView
// // // // //               showsVerticalScrollIndicator={false}
// // // // //               keyboardShouldPersistTaps="handled"
// // // // //             >
// // // // //               {/* MODAL HEADER */}
// // // // //               <View style={styles.modalHeader}>
// // // // //                 <Text style={styles.modalTitle}>
// // // // //                   Add Subject Details
// // // // //                 </Text>

// // // // //                 <Text
// // // // //                   style={styles.modalCourseName}
// // // // //                   numberOfLines={1}
// // // // //                 >
// // // // //                   {selectedCourse?.course_name ||
// // // // //                     selectedCourse?.courseTitle}
// // // // //                 </Text>
// // // // //               </View>

// // // // //               {/* =================================================
// // // // //                   GRADE
// // // // //               ================================================== */}
// // // // //               <View style={styles.inputGroup}>
// // // // //                 <Text style={styles.inputLabel}>
// // // // //                   Grade Achieved
// // // // //                 </Text>

// // // // //                 <View style={styles.inputWrapper}>
// // // // //                   <Icon
// // // // //                     name="workspace-premium"
// // // // //                     size={20}
// // // // //                     color="#64748B"
// // // // //                     style={styles.inputIcon}
// // // // //                   />

// // // // //                   <TextInput
// // // // //                     style={styles.textInput}
// // // // //                     placeholder="e.g. A, B, C, D, F"
// // // // //                     placeholderTextColor="#94A3B8"
// // // // //                     value={grade}
// // // // //                     maxLength={1}
// // // // //                     autoCapitalize="characters"
// // // // //                     onChangeText={setGrade}
// // // // //                   />
// // // // //                 </View>
// // // // //               </View>

// // // // //               {/* =================================================
// // // // //                   INSTITUTE
// // // // //               ================================================== */}
// // // // //               <View style={styles.inputGroup}>
// // // // //                 <Text style={styles.inputLabel}>
// // // // //                   Institute
// // // // //                 </Text>

// // // // //                 <View style={styles.inputWrapper}>
// // // // //                   <Icon
// // // // //                     name="account-balance"
// // // // //                     size={20}
// // // // //                     color="#64748B"
// // // // //                     style={styles.inputIcon}
// // // // //                   />

// // // // //                   <TextInput
// // // // //                     style={styles.textInput}
// // // // //                     placeholder="e.g. BIIT University"
// // // // //                     placeholderTextColor="#94A3B8"
// // // // //                     value={institute}
// // // // //                     maxLength={150}
// // // // //                     onChangeText={setInstitute}
// // // // //                     autoCapitalize="words"
// // // // //                   />
// // // // //                 </View>

// // // // //                 <Text style={styles.helperText}>
// // // // //                   Enter the institute from which you learned
// // // // //                   this course.
// // // // //                 </Text>
// // // // //               </View>

// // // // //               {/* =================================================
// // // // //                   HOURLY RATE
// // // // //               ================================================== */}
// // // // //               <View style={styles.inputGroup}>
// // // // //                 <Text style={styles.inputLabel}>
// // // // //                   Hourly Rate (PKR)
// // // // //                 </Text>

// // // // //                 <View style={styles.inputWrapper}>
// // // // //                   <Icon
// // // // //                     name="payments"
// // // // //                     size={20}
// // // // //                     color="#64748B"
// // // // //                     style={styles.inputIcon}
// // // // //                   />

// // // // //                   <TextInput
// // // // //                     style={styles.textInput}
// // // // //                     placeholder="e.g. 1500"
// // // // //                     placeholderTextColor="#94A3B8"
// // // // //                     keyboardType="decimal-pad"
// // // // //                     value={hourlyRate}
// // // // //                     onChangeText={setHourlyRate}
// // // // //                   />
// // // // //                 </View>

// // // // //                 {/* ADMIN RATE RANGE */}
// // // // //                 {minRate !== null &&
// // // // //                   maxRate !== null && (
// // // // //                     <View style={styles.rateRangeBox}>
// // // // //                       <Icon
// // // // //                         name="info-outline"
// // // // //                         size={16}
// // // // //                         color="#64748B"
// // // // //                       />

// // // // //                       <Text
// // // // //                         style={styles.rateRangeText}
// // // // //                       >
// // // // //                         Allowed rate: Rs. {minRate} - Rs.{" "}
// // // // //                         {maxRate} / hour
// // // // //                       </Text>
// // // // //                     </View>
// // // // //                   )}
// // // // //               </View>

// // // // //               {/* =================================================
// // // // //                   BUTTONS
// // // // //               ================================================== */}
// // // // //               <View style={styles.modalButtons}>
// // // // //                 <TouchableOpacity
// // // // //                   style={styles.cancelBtn}
// // // // //                   activeOpacity={0.7}
// // // // //                   onPress={() =>
// // // // //                     setGradeModalVisible(false)
// // // // //                   }
// // // // //                 >
// // // // //                   <Text style={styles.cancelText}>
// // // // //                     Cancel
// // // // //                   </Text>
// // // // //                 </TouchableOpacity>

// // // // //                 <TouchableOpacity
// // // // //                   style={styles.saveBtn}
// // // // //                   activeOpacity={0.8}
// // // // //                   onPress={addCourse}
// // // // //                 >
// // // // //                   <Text style={styles.saveText}>
// // // // //                     Save Course
// // // // //                   </Text>
// // // // //                 </TouchableOpacity>
// // // // //               </View>
// // // // //             </ScrollView>
// // // // //           </View>
// // // // //         </View>
// // // // //       </Modal>

// // // // //       {/* =====================================================
// // // // //           BOTTOM NAVIGATION
// // // // //       ====================================================== */}
// // // // //       <View style={styles.bottomNav}>
// // // // //         <TouchableOpacity
// // // // //           style={styles.navItem}
// // // // //           activeOpacity={0.7}
// // // // //           onPress={() =>
// // // // //             navigation.navigate("TutorHome")
// // // // //           }
// // // // //         >
// // // // //           <Icon
// // // // //             name="calendar-month"
// // // // //             size={22}
// // // // //             color="#94A3B8"
// // // // //           />

// // // // //           <Text style={styles.inactiveTab}>
// // // // //             Schedule
// // // // //           </Text>
// // // // //         </TouchableOpacity>

// // // // //         <TouchableOpacity
// // // // //           style={styles.navItem}
// // // // //           activeOpacity={0.7}
// // // // //           onPress={() =>
// // // // //             navigation.navigate(
// // // // //               "TutorStudentRequest"
// // // // //             )
// // // // //           }
// // // // //         >
// // // // //           <Icon
// // // // //             name="description"
// // // // //             size={22}
// // // // //             color="#94A3B8"
// // // // //           />

// // // // //           <Text style={styles.inactiveTab}>
// // // // //             Request
// // // // //           </Text>
// // // // //         </TouchableOpacity>

// // // // //         <TouchableOpacity
// // // // //           style={styles.navItem}
// // // // //           activeOpacity={0.7}
// // // // //           onPress={() =>
// // // // //             navigation.navigate(
// // // // //               "TutorTodayClasses"
// // // // //             )
// // // // //           }
// // // // //         >
// // // // //           <Icon
// // // // //             name="school"
// // // // //             size={22}
// // // // //             color="#94A3B8"
// // // // //           />

// // // // //           <Text style={styles.inactiveTab}>
// // // // //             Today
// // // // //           </Text>
// // // // //         </TouchableOpacity>

// // // // //         <TouchableOpacity
// // // // //           style={styles.navItem}
// // // // //           activeOpacity={0.7}
// // // // //         >
// // // // //           <Icon
// // // // //             name="add-box"
// // // // //             size={22}
// // // // //             color={
// // // // //               colors.primary || "#4F46E5"
// // // // //             }
// // // // //           />

// // // // //           <Text style={styles.activeTab}>
// // // // //             Add
// // // // //           </Text>
// // // // //         </TouchableOpacity>
// // // // //       </View>
// // // // //     </SafeAreaView>
// // // // //   );
// // // // // };

// // // // // export default TutorAddSubject;

// // // // // const styles = StyleSheet.create({
// // // // //   container: {
// // // // //     flex: 1,
// // // // //     backgroundColor: "#F8FAFC",
// // // // //   },

// // // // //   // =========================================================
// // // // //   // HEADER
// // // // //   // =========================================================

// // // // //   header: {
// // // // //     height: 60,
// // // // //     backgroundColor: "#FFFFFF",
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     justifyContent: "space-between",
// // // // //     paddingHorizontal: 16,
// // // // //     borderBottomWidth: 1,
// // // // //     borderBottomColor: "#F1F5F9",

// // // // //     ...Platform.select({
// // // // //       ios: {
// // // // //         shadowColor: "#0F172A",
// // // // //         shadowOffset: {
// // // // //           width: 0,
// // // // //           height: 2,
// // // // //         },
// // // // //         shadowOpacity: 0.04,
// // // // //         shadowRadius: 8,
// // // // //       },

// // // // //       android: {
// // // // //         elevation: 2,
// // // // //       },
// // // // //     }),
// // // // //   },

// // // // //   iconBtn: {
// // // // //     width: 40,
// // // // //     height: 40,
// // // // //     borderRadius: 10,
// // // // //     backgroundColor: "#F1F5F9",
// // // // //     justifyContent: "center",
// // // // //     alignItems: "center",
// // // // //   },

// // // // //   headerCenter: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //   },

// // // // //   logoImage: {
// // // // //     width: 26,
// // // // //     height: 26,
// // // // //     marginRight: 8,
// // // // //   },

// // // // //   logoText: {
// // // // //     fontSize: 16,
// // // // //     fontWeight: "700",
// // // // //     color: colors.primary || "#4F46E5",
// // // // //     letterSpacing: -0.3,
// // // // //   },

// // // // //   // =========================================================
// // // // //   // CONTENT
// // // // //   // =========================================================

// // // // //   content: {
// // // // //     flex: 1,
// // // // //     paddingHorizontal: 16,
// // // // //     paddingTop: 16,
// // // // //   },

// // // // //   sectionHeader: {
// // // // //     flexDirection: "row",
// // // // //     justifyContent: "space-between",
// // // // //     alignItems: "center",
// // // // //     marginBottom: 16,
// // // // //   },

// // // // //   sectionTitle: {
// // // // //     fontSize: 18,
// // // // //     fontWeight: "700",
// // // // //     color: "#0F172A",
// // // // //     letterSpacing: -0.3,
// // // // //   },

// // // // //   sectionSubtitle: {
// // // // //     fontSize: 12,
// // // // //     color: "#64748B",
// // // // //     marginTop: 2,
// // // // //   },

// // // // //   countBadge: {
// // // // //     backgroundColor: "#EEF2FF",
// // // // //     paddingHorizontal: 10,
// // // // //     paddingVertical: 4,
// // // // //     borderRadius: 12,
// // // // //   },

// // // // //   countBadgeText: {
// // // // //     fontSize: 12,
// // // // //     fontWeight: "700",
// // // // //     color: colors.primary || "#4F46E5",
// // // // //   },

// // // // //   closeBtn: {
// // // // //     width: 36,
// // // // //     height: 36,
// // // // //     borderRadius: 18,
// // // // //     backgroundColor: "#F1F5F9",
// // // // //     justifyContent: "center",
// // // // //     alignItems: "center",
// // // // //   },

// // // // //   scrollList: {
// // // // //     paddingBottom: 100,
// // // // //   },

// // // // //   // =========================================================
// // // // //   // MY COURSE CARD
// // // // //   // =========================================================

// // // // //   courseCard: {
// // // // //     backgroundColor: "#FFFFFF",
// // // // //     borderRadius: 16,
// // // // //     padding: 16,
// // // // //     marginBottom: 12,
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#E2E8F0",

// // // // //     ...Platform.select({
// // // // //       ios: {
// // // // //         shadowColor: "#0F172A",
// // // // //         shadowOffset: {
// // // // //           width: 0,
// // // // //           height: 2,
// // // // //         },
// // // // //         shadowOpacity: 0.03,
// // // // //         shadowRadius: 8,
// // // // //       },

// // // // //       android: {
// // // // //         elevation: 1,
// // // // //       },
// // // // //     }),
// // // // //   },

// // // // //   cardHeader: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //   },

// // // // //   courseIconBox: {
// // // // //     width: 42,
// // // // //     height: 42,
// // // // //     borderRadius: 12,
// // // // //     backgroundColor: "#EEF2FF",
// // // // //     justifyContent: "center",
// // // // //     alignItems: "center",
// // // // //     marginRight: 12,
// // // // //   },

// // // // //   courseInfo: {
// // // // //     flex: 1,
// // // // //   },

// // // // //   courseName: {
// // // // //     fontSize: 15,
// // // // //     fontWeight: "700",
// // // // //     color: "#0F172A",
// // // // //     marginBottom: 4,
// // // // //   },

// // // // //   // =========================================================
// // // // //   // INSTITUTE / DETAILS
// // // // //   // =========================================================

// // // // //   detailRow: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     marginBottom: 4,
// // // // //   },

// // // // //   detailText: {
// // // // //     fontSize: 12,
// // // // //     color: "#64748B",
// // // // //     marginLeft: 5,
// // // // //     flex: 1,
// // // // //   },

// // // // //   rateRow: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //   },

// // // // //   rateText: {
// // // // //     fontSize: 13,
// // // // //     fontWeight: "700",
// // // // //     color: "#0F172A",
// // // // //     marginLeft: 4,
// // // // //   },

// // // // //   rateUnit: {
// // // // //     fontSize: 12,
// // // // //     fontWeight: "500",
// // // // //     color: "#64748B",
// // // // //   },

// // // // //   gradeBadge: {
// // // // //     paddingHorizontal: 10,
// // // // //     paddingVertical: 6,
// // // // //     borderRadius: 8,
// // // // //     marginLeft: 8,
// // // // //   },

// // // // //   gradeText: {
// // // // //     fontSize: 12,
// // // // //     fontWeight: "700",
// // // // //   },

// // // // //   // =========================================================
// // // // //   // AVAILABLE COURSE
// // // // //   // =========================================================

// // // // //   availableCard: {
// // // // //     backgroundColor: "#FFFFFF",
// // // // //     borderRadius: 14,
// // // // //     padding: 16,
// // // // //     marginBottom: 10,
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#E2E8F0",
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     justifyContent: "space-between",
// // // // //   },

// // // // //   availableLeft: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     flex: 1,
// // // // //     marginRight: 10,
// // // // //   },

// // // // //   availableIconBox: {
// // // // //     width: 36,
// // // // //     height: 36,
// // // // //     borderRadius: 10,
// // // // //     backgroundColor: "#EEF2FF",
// // // // //     justifyContent: "center",
// // // // //     alignItems: "center",
// // // // //     marginRight: 12,
// // // // //   },

// // // // //   availableName: {
// // // // //     fontSize: 14,
// // // // //     fontWeight: "600",
// // // // //     color: "#1E293B",
// // // // //     flex: 1,
// // // // //   },

// // // // //   // =========================================================
// // // // //   // EMPTY
// // // // //   // =========================================================

// // // // //   emptyContainer: {
// // // // //     alignItems: "center",
// // // // //     justifyContent: "center",
// // // // //     paddingVertical: 48,
// // // // //     paddingHorizontal: 24,
// // // // //   },

// // // // //   emptyIconCircle: {
// // // // //     width: 72,
// // // // //     height: 72,
// // // // //     borderRadius: 36,
// // // // //     backgroundColor: "#F1F5F9",
// // // // //     justifyContent: "center",
// // // // //     alignItems: "center",
// // // // //     marginBottom: 16,
// // // // //   },

// // // // //   emptyTitle: {
// // // // //     fontSize: 16,
// // // // //     fontWeight: "700",
// // // // //     color: "#0F172A",
// // // // //     marginBottom: 6,
// // // // //   },

// // // // //   emptySubtext: {
// // // // //     fontSize: 13,
// // // // //     color: "#64748B",
// // // // //     textAlign: "center",
// // // // //     lineHeight: 18,
// // // // //   },

// // // // //   // =========================================================
// // // // //   // FLOATING BUTTON
// // // // //   // =========================================================

// // // // //   floatingBtn: {
// // // // //     position: "absolute",
// // // // //     right: 20,
// // // // //     bottom: 80,
// // // // //     width: 56,
// // // // //     height: 56,
// // // // //     borderRadius: 28,
// // // // //     backgroundColor:
// // // // //       colors.primary || "#4F46E5",
// // // // //     justifyContent: "center",
// // // // //     alignItems: "center",

// // // // //     ...Platform.select({
// // // // //       ios: {
// // // // //         shadowColor:
// // // // //           colors.primary || "#4F46E5",
// // // // //         shadowOffset: {
// // // // //           width: 0,
// // // // //           height: 6,
// // // // //         },
// // // // //         shadowOpacity: 0.35,
// // // // //         shadowRadius: 10,
// // // // //       },

// // // // //       android: {
// // // // //         elevation: 6,
// // // // //       },
// // // // //     }),
// // // // //   },

// // // // //   // =========================================================
// // // // //   // MODAL
// // // // //   // =========================================================

// // // // //   modalOverlay: {
// // // // //     flex: 1,
// // // // //     backgroundColor:
// // // // //       "rgba(15, 23, 42, 0.6)",
// // // // //     justifyContent: "center",
// // // // //     alignItems: "center",
// // // // //     padding: 20,
// // // // //   },

// // // // //   modalCard: {
// // // // //     width: "100%",
// // // // //     maxHeight: "90%",
// // // // //     backgroundColor: "#FFFFFF",
// // // // //     borderRadius: 20,
// // // // //     padding: 24,

// // // // //     ...Platform.select({
// // // // //       ios: {
// // // // //         shadowColor: "#0F172A",
// // // // //         shadowOffset: {
// // // // //           width: 0,
// // // // //           height: 10,
// // // // //         },
// // // // //         shadowOpacity: 0.15,
// // // // //         shadowRadius: 20,
// // // // //       },

// // // // //       android: {
// // // // //         elevation: 8,
// // // // //       },
// // // // //     }),
// // // // //   },

// // // // //   modalHeader: {
// // // // //     marginBottom: 20,
// // // // //   },

// // // // //   modalTitle: {
// // // // //     fontSize: 18,
// // // // //     fontWeight: "700",
// // // // //     color: "#0F172A",
// // // // //   },

// // // // //   modalCourseName: {
// // // // //     fontSize: 14,
// // // // //     color: colors.primary || "#4F46E5",
// // // // //     fontWeight: "600",
// // // // //     marginTop: 2,
// // // // //   },

// // // // //   // =========================================================
// // // // //   // INPUTS
// // // // //   // =========================================================

// // // // //   inputGroup: {
// // // // //     marginBottom: 16,
// // // // //   },

// // // // //   inputLabel: {
// // // // //     fontSize: 12,
// // // // //     fontWeight: "600",
// // // // //     color: "#475569",
// // // // //     marginBottom: 6,
// // // // //     textTransform: "uppercase",
// // // // //     letterSpacing: 0.4,
// // // // //   },

// // // // //   inputWrapper: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     backgroundColor: "#F8FAFC",
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#E2E8F0",
// // // // //     borderRadius: 12,
// // // // //     paddingHorizontal: 12,
// // // // //     height: 48,
// // // // //   },

// // // // //   inputIcon: {
// // // // //     marginRight: 8,
// // // // //   },

// // // // //   textInput: {
// // // // //     flex: 1,
// // // // //     fontSize: 15,
// // // // //     color: "#0F172A",
// // // // //     fontWeight: "600",
// // // // //   },

// // // // //   helperText: {
// // // // //     fontSize: 11,
// // // // //     color: "#94A3B8",
// // // // //     marginTop: 5,
// // // // //   },

// // // // //   // =========================================================
// // // // //   // RATE RANGE
// // // // //   // =========================================================

// // // // //   rateRangeBox: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     backgroundColor: "#F1F5F9",
// // // // //     borderRadius: 8,
// // // // //     paddingHorizontal: 10,
// // // // //     paddingVertical: 8,
// // // // //     marginTop: 7,
// // // // //   },

// // // // //   rateRangeText: {
// // // // //     fontSize: 11,
// // // // //     color: "#64748B",
// // // // //     marginLeft: 6,
// // // // //     fontWeight: "500",
// // // // //   },

// // // // //   // =========================================================
// // // // //   // MODAL BUTTONS
// // // // //   // =========================================================

// // // // //   modalButtons: {
// // // // //     flexDirection: "row",
// // // // //     marginTop: 8,
// // // // //   },

// // // // //   cancelBtn: {
// // // // //     flex: 1,
// // // // //     height: 48,
// // // // //     borderRadius: 12,
// // // // //     backgroundColor: "#F1F5F9",
// // // // //     justifyContent: "center",
// // // // //     alignItems: "center",
// // // // //     marginRight: 6,
// // // // //   },

// // // // //   saveBtn: {
// // // // //     flex: 1,
// // // // //     height: 48,
// // // // //     borderRadius: 12,
// // // // //     backgroundColor:
// // // // //       colors.primary || "#4F46E5",
// // // // //     justifyContent: "center",
// // // // //     alignItems: "center",
// // // // //     marginLeft: 6,
// // // // //   },

// // // // //   cancelText: {
// // // // //     fontSize: 14,
// // // // //     fontWeight: "600",
// // // // //     color: "#64748B",
// // // // //   },

// // // // //   saveText: {
// // // // //     fontSize: 14,
// // // // //     fontWeight: "700",
// // // // //     color: "#FFFFFF",
// // // // //   },

// // // // //   // =========================================================
// // // // //   // BOTTOM NAV
// // // // //   // =========================================================

// // // // //   bottomNav: {
// // // // //     flexDirection: "row",
// // // // //     height: 60,
// // // // //     backgroundColor: "#FFFFFF",
// // // // //     borderTopWidth: 1,
// // // // //     borderTopColor: "#F1F5F9",
// // // // //     position: "absolute",
// // // // //     bottom: 0,
// // // // //     left: 0,
// // // // //     right: 0,
// // // // //   },

// // // // //   navItem: {
// // // // //     flex: 1,
// // // // //     justifyContent: "center",
// // // // //     alignItems: "center",
// // // // //   },

// // // // //   inactiveTab: {
// // // // //     fontSize: 11,
// // // // //     fontWeight: "500",
// // // // //     color: "#94A3B8",
// // // // //     marginTop: 2,
// // // // //   },

// // // // //   activeTab: {
// // // // //     fontSize: 11,
// // // // //     fontWeight: "700",
// // // // //     color:
// // // // //       colors.primary || "#4F46E5",
// // // // //     marginTop: 2,
// // // // //   },
// // // // // });
