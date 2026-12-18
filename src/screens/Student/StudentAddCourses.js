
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
  TextInput,
  StatusBar,
  Platform,
  ActivityIndicator,
  Modal,
  Linking,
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

const PRIMARY = colors.primary || "#1E8E7E";
const MAX_UPLOAD_SIZE = 100 * 1024 * 1024;

const ALLOWED_EXTENSIONS = [
  ".pdf",
  ".doc",
  ".docx",
  ".jpg",
  ".jpeg",
  ".png",
];

const StudentAddCourses = ({ navigation }) => {
  // =====================================================
  // COURSES
  // =====================================================

  const [myCourses, setMyCourses] = useState([]);
  const [availableCourses, setAvailableCourses] = useState([]);

  const [showCourses, setShowCourses] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [loading, setLoading] = useState(false);
  const [addingId, setAddingId] = useState(null);

  const [planCourse, setPlanCourse] = useState(null);
  const [chosenPlan, setChosenPlan] = useState(null);

  const coursePlans = [
    {
      key: "normal",
      title: "Normal",
      description: "16 weeks · 1 class per week",
    },
    {
      key: "fast8",
      title: "Fast track",
      description: "8 weeks · 2 classes per week",
    },
    {
      key: "fast4",
      title: "Fast track",
      description: "4 weeks · 4 classes per week",
    },
  ];

  // =====================================================
  // UPLOAD COURSE CONTENT
  // =====================================================

  const [showContentModal, setShowContentModal] = useState(false);
  const [selectedCourse, setSelectedCourse] = useState(null);

  const [contentDescription, setContentDescription] = useState("");
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [uploadingContent, setUploadingContent] = useState(false);

  // =====================================================
  // VIEW COURSE CONTENT
  // =====================================================

  const [showCourseContentModal, setShowCourseContentModal] =
    useState(false);

  const [courseContent, setCourseContent] = useState([]);
  const [selectedContentCourse, setSelectedContentCourse] = useState(null);
  const [loadingCourseContent, setLoadingCourseContent] = useState(false);

  // =====================================================
  // UPDATE COURSE CONTENT
  // =====================================================

  const [showEditModal, setShowEditModal] = useState(false);
  const [editingContent, setEditingContent] = useState(null);

  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editFile, setEditFile] = useState(null);
  const [updatingContent, setUpdatingContent] = useState(false);

  // =====================================================
  // DELETE COURSE CONTENT
  // =====================================================

  const [deletingContentId, setDeletingContentId] = useState(null);

  // =====================================================
  // INITIAL LOAD
  // =====================================================

  useEffect(() => {
    fetchMyCourses();
  }, []);

  // =====================================================
  // GET TOKEN
  // =====================================================

  const getToken = async () => {
    const token = await AsyncStorage.getItem("token");

    if (!token) {
      Alert.alert(
        "Login Required",
        "Your login session has expired. Please login again."
      );

      return null;
    }

    return token;
  };

  // =====================================================
  // SAFE JSON RESPONSE
  // =====================================================

  const readJsonResponse = async (response) => {
    try {
      return await response.json();
    } catch {
      return {};
    }
  };

  // =====================================================
  // FETCH MY COURSES
  // =====================================================

  const fetchMyCourses = async () => {
    try {
      setLoading(true);

      const token = await getToken();

      if (!token) return;

      const res = await apiFetch(
        `${BASE_URL}/Student/my-courses-for-student-add-courses`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
        }
      );

      const data = await readJsonResponse(res);

      console.log("MY COURSES RESPONSE:", data);

      if (res.ok) {
        const courses = Array.isArray(data)
          ? data
          : Array.isArray(data?.data)
          ? data.data
          : [];

        setMyCourses(courses);
      } else {
        Alert.alert(
          "Error",
          data?.message || "Unable to fetch your courses."
        );
      }
    } catch (error) {
      console.log("FETCH MY COURSES ERROR:", error);

      Alert.alert("Network Error", "Unable to connect to server.");
    } finally {
      setLoading(false);
    }
  };

  // =====================================================
  // OPEN COURSE CATALOG
  // =====================================================

  const openCourseCatalog = () => {
    setSearchQuery("");
    setAvailableCourses([]);
    setShowCourses(true);
  };

  // =====================================================
  // FETCH COURSES FROM BACKEND
  // GET /Student/all-courses?search=
  // =====================================================

  const fetchAllCourses = async (search = "") => {
    try {
      setLoading(true);

      const token = await getToken();

      if (!token) {
        setShowCourses(false);
        return;
      }

      const trimmedSearch = search.trim();

      const url = trimmedSearch
        ? `${BASE_URL}/Student/all-courses?search=${encodeURIComponent(
            trimmedSearch
          )}`
        : `${BASE_URL}/Student/all-courses`;

      const res = await apiFetch(url, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
      });

      const responseData = await readJsonResponse(res);

      console.log("ALL COURSES RESPONSE:", responseData);

      if (res.ok && responseData?.success !== false) {
        const courses = Array.isArray(responseData?.data)
          ? responseData.data
          : Array.isArray(responseData)
          ? responseData
          : [];

        setAvailableCourses(courses);
      } else {
        setAvailableCourses([]);

        Alert.alert(
          "Error",
          responseData?.message || "Unable to load courses."
        );
      }
    } catch (error) {
      console.log("FETCH ALL COURSES ERROR:", error);

      setAvailableCourses([]);

      Alert.alert("Network Error", "Unable to connect to server.");
    } finally {
      setLoading(false);
    }
  };

  // =====================================================
  // SERVER SEARCH WITH DEBOUNCE
  // =====================================================

  useEffect(() => {
    if (!showCourses) return;

    const timer = setTimeout(() => {
      fetchAllCourses(searchQuery);
    }, 400);

    return () => clearTimeout(timer);
  }, [searchQuery, showCourses]);

  // =====================================================
  // COURSE CODES
  // =====================================================

  const getCourseCodes = (course) => {
    if (!Array.isArray(course?.course_codes)) return [];

    return course.course_codes;
  };

  // =====================================================
  // FETCH COURSE CONTENT
  // GET /Student/my-course-content/{courseId}
  // =====================================================

  const fetchCourseContent = async (course) => {
    if (!course?.course_id) {
      Alert.alert("Error", "Course information is missing.");
      return;
    }

    setSelectedContentCourse(course);
    setCourseContent([]);
    setShowCourseContentModal(true);
    setLoadingCourseContent(true);

    try {
      const token = await getToken();

      if (!token) {
        setShowCourseContentModal(false);
        return;
      }

      const url = `${BASE_URL}/Student/my-course-content/${course.course_id}`;

      const res = await apiFetch(url, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
      });

      const data = await readJsonResponse(res);

      console.log("COURSE CONTENT RESPONSE:", data);

      if (res.ok) {
        const content = Array.isArray(data?.data)
          ? data.data
          : Array.isArray(data)
          ? data
          : [];

        setCourseContent(content);
      } else {
        setCourseContent([]);

        Alert.alert(
          "Error",
          data?.message || "Unable to fetch course content."
        );
      }
    } catch (error) {
      console.log("FETCH COURSE CONTENT ERROR:", error);

      setCourseContent([]);

      Alert.alert(
        "Network Error",
        "Unable to connect to server while fetching course content."
      );
    } finally {
      setLoadingCourseContent(false);
    }
  };

  // =====================================================
  // GET FILE URL
  // =====================================================

  const getFileUrl = (filePath) => {
    if (!filePath) return null;

    if (
      filePath.startsWith("http://") ||
      filePath.startsWith("https://")
    ) {
      return filePath;
    }

    const cleanPath = filePath.replace(/^\/+/, "");
    const serverRoot = BASE_URL.replace(/\/api\/?$/i, "");

    return `${serverRoot}/${cleanPath}`;
  };

  // =====================================================
  // OPEN COURSE CONTENT FILE
  // =====================================================

  const openCourseContentFile = async (content) => {
    try {
      const filePath = content?.file_path;

      if (!filePath) {
        Alert.alert("File Not Found", "File path is not available.");
        return;
      }

      const fileUrl = getFileUrl(filePath);

      if (!fileUrl) {
        Alert.alert("File Error", "Unable to create file URL.");
        return;
      }

      const supported = await Linking.canOpenURL(fileUrl);

      if (!supported) {
        Alert.alert(
          "Unable to Open",
          "This file cannot be opened on your device."
        );

        return;
      }

      await Linking.openURL(fileUrl);
    } catch (error) {
      console.log("OPEN FILE ERROR:", error);

      Alert.alert("File Error", "Unable to open course content file.");
    }
  };

  // =====================================================
  // CLOSE COURSE CONTENT MODAL
  // =====================================================

  const closeCourseContentModal = () => {
    if (loadingCourseContent || updatingContent || deletingContentId) {
      return;
    }

    setShowCourseContentModal(false);
    setSelectedContentCourse(null);
    setCourseContent([]);
  };

  // =====================================================
  // ADD COURSE
  // =====================================================

  const addCourse = async (course, planKey) => {
    if (!planKey) {
      Alert.alert(
        "Choose a plan",
        "Select a course plan before enrolling."
      );

      return;
    }

    if (!course?.course_id) {
      Alert.alert("Error", "Invalid course information.");
      return;
    }

    try {
      setAddingId(course.course_id);

      const token = await getToken();

      if (!token) return;

      const res = await apiFetch(`${BASE_URL}/Student/add-courses`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
        body: JSON.stringify({
          courseIds: [course.course_id],
          planKey,
        }),
      });

      const data = await readJsonResponse(res);

      console.log("ADD COURSE RESPONSE:", data);

      if (res.ok) {
        setPlanCourse(null);
        setChosenPlan(null);
        setSelectedCourse(course);

        setContentDescription("");
        setSelectedFiles([]);

        setShowCourses(false);
        setAvailableCourses([]);
        setSearchQuery("");

        setShowContentModal(true);

        await fetchMyCourses();
      } else {
        Alert.alert(
          "Error",
          data?.message || "Unable to add course."
        );
      }
    } catch (error) {
      console.log("ADD COURSE ERROR:", error);

      Alert.alert("Error", "Unable to connect to server.");
    } finally {
      setAddingId(null);
    }
  };

  // =====================================================
  // TOP 5 TUTOR RECOMMENDATIONS
  // =====================================================

  const openTopTutors = (course, plan) => {
    const planDetails = {
      normal: { planType: "Normal", planWeeks: 16, planClassesPerWeek: 1 },
      fast8: { planType: "Accelerated", planWeeks: 8, planClassesPerWeek: 2 },
      fast4: { planType: "Accelerated", planWeeks: 4, planClassesPerWeek: 4 },
    }[plan.key];

    setPlanCourse(null);
    setChosenPlan(null);

    navigation.navigate("TopTutors", {
      courseId: course.course_id,
      courseName: course.course_name,
      isEnrolled: false,
      planKey: plan.key,
      ...planDetails,
    });
  };

  // =====================================================
  // MIME TYPE
  // =====================================================

  const getMimeTypeFromFileName = (fileName) => {
    if (!fileName) return "application/octet-stream";

    const extension = fileName.split(".").pop()?.toLowerCase();

    switch (extension) {
      case "pdf":
        return "application/pdf";

      case "doc":
        return "application/msword";

      case "docx":
        return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

      case "jpg":
      case "jpeg":
        return "image/jpeg";

      case "png":
        return "image/png";

      default:
        return "application/octet-stream";
    }
  };

  // =====================================================
  // GET FILE EXTENSION
  // =====================================================

  const getFileExtension = (fileName) => {
    const index = String(fileName || "").lastIndexOf(".");

    return index >= 0
      ? String(fileName).substring(index).toLowerCase()
      : "";
  };

  // =====================================================
  // VALIDATE SELECTED FILES
  // =====================================================

  const validateFiles = (files) => {
    if (!files || files.length === 0) {
      return "Please select at least one file.";
    }

    let totalSize = 0;

    for (const file of files) {
      if (!file?.uri) {
        return "One of the selected files has an invalid URI.";
      }

      if (!file.name) {
        return "One of the selected files has no filename.";
      }

      const extension = getFileExtension(file.name);

      if (!ALLOWED_EXTENSIONS.includes(extension)) {
        return `${file.name} has an invalid file format.`;
      }

      if (file.size > MAX_UPLOAD_SIZE) {
        return `${file.name} exceeds the 100 MB limit.`;
      }

      totalSize += Number(file.size || 0);
    }

    if (totalSize > MAX_UPLOAD_SIZE) {
      return "Total upload size cannot exceed 100 MB.";
    }

    return null;
  };

  // =====================================================
  // PREPARE FILES USING DOCUMENT PICKER
  // =====================================================

  const preparePickedFiles = async (results) => {
    const copyResults = await keepLocalCopy({
      files: results.map((file, index) => ({
        uri: file.uri,
        fileName: file.name || `course_content_${Date.now()}_${index}`,
      })),
      destination: "cachesDirectory",
    });

    const preparedFiles = [];

    for (let i = 0; i < copyResults.length; i++) {
      const copyResult = copyResults[i];
      const originalFile = results[i];

      if (!copyResult || copyResult.status !== "success") {
        throw new Error(
          copyResult?.copyError || `Unable to prepare ${originalFile.name}.`
        );
      }

      if (!copyResult.localUri) {
        throw new Error("Local file URI is missing.");
      }

      const fileName =
        originalFile.name || `course_content_${Date.now()}_${i}`;

      preparedFiles.push({
        uri: copyResult.localUri,
        name: fileName,
        type:
          originalFile.type ||
          getMimeTypeFromFileName(fileName),
        size: Number(originalFile.size || 0),
      });
    }

    return preparedFiles;
  };

  // =====================================================
  // PICK MULTIPLE COURSE CONTENT FILES
  // =====================================================

  const pickCourseContent = async () => {
    try {
      const results = await pick({
        type: [
          types.pdf,
          types.doc,
          types.docx,
          types.images,
        ],
        allowMultiSelection: true,
        allowVirtualFiles: false,
      });

      if (!results || results.length === 0) return;

      const preparedFiles = await preparePickedFiles(results);

      const combinedFiles = [...selectedFiles, ...preparedFiles];

      const validationError = validateFiles(combinedFiles);

      if (validationError) {
        Alert.alert("Invalid Files", validationError);
        return;
      }

      setSelectedFiles(combinedFiles);

      Alert.alert(
        "Files Selected",
        `${preparedFiles.length} file(s) added successfully.`
      );
    } catch (error) {
      if (
        isErrorWithCode(error) &&
        error.code === errorCodes.OPERATION_CANCELED
      ) {
        return;
      }

      console.log("FILE PICKER ERROR:", error);

      Alert.alert(
        "File Error",
        error?.message || "Unable to select files."
      );
    }
  };

  // =====================================================
  // REMOVE SELECTED UPLOAD FILE
  // =====================================================

  const removeSelectedFile = (index) => {
    setSelectedFiles((previous) =>
      previous.filter((_, i) => i !== index)
    );
  };

  // =====================================================
  // UPLOAD COURSE CONTENT
  //
  // POST /Student/upload-course-content
  //
  // Backend DTO:
  // course_id
  // description
  // files (multiple)
  //
  // IMPORTANT:
  // Backend automatically generates title from filename.
  // =====================================================

  const uploadCourseContent = async () => {
    if (!selectedCourse?.course_id) {
      Alert.alert("Error", "Course information is missing.");
      return;
    }

    if (selectedFiles.length === 0) {
      Alert.alert(
        "Required",
        "Please select at least one Course Content file."
      );

      return;
    }

    const validationError = validateFiles(selectedFiles);

    if (validationError) {
      Alert.alert("Invalid Files", validationError);
      return;
    }

    try {
      const token = await getToken();

      if (!token) return;

      setUploadingContent(true);

      const uploadUrl = `${BASE_URL}/Student/upload-course-content`;

      const formData = [
        {
          name: "course_id",
          data: String(selectedCourse.course_id),
        },
        {
          name: "description",
          data: contentDescription.trim(),
        },
      ];

      // Send all selected files using the SAME field name: files
      selectedFiles.forEach((file) => {
        const filePath = file.uri.startsWith("file://")
          ? file.uri.replace("file://", "")
          : file.uri;

        formData.push({
          name: "files",
          filename: file.name,
          type:
            file.type ||
            getMimeTypeFromFileName(file.name),
          data: ReactNativeBlobUtil.wrap(filePath),
        });
      });

      console.log("UPLOADING COURSE:", selectedCourse.course_id);
      console.log("TOTAL FILES:", selectedFiles.length);

      const response = await ReactNativeBlobUtil.fetch(
        "POST",
        uploadUrl,
        {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
          "Content-Type": "multipart/form-data",
        },
        formData
      );

      const status = response.info().status;

      let data = {};

      try {
        data = response.data
          ? JSON.parse(response.data)
          : {};
      } catch (error) {
        console.log("UPLOAD JSON PARSE ERROR:", error);
      }

      console.log("UPLOAD STATUS:", status);
      console.log("UPLOAD RESPONSE:", data);

      if (status >= 200 && status < 300) {
        const uploadedCount =
          data?.totalUploaded || selectedFiles.length;

        Alert.alert(
          "Success",
          `${data?.message || "Course content uploaded successfully."}\n\nFiles uploaded: ${uploadedCount}`,
          [
            {
              text: "OK",
              onPress: async () => {
                setShowContentModal(false);
                setSelectedCourse(null);
                setContentDescription("");
                setSelectedFiles([]);

                await fetchMyCourses();
              },
            },
          ]
        );
      } else {
        Alert.alert(
          "Upload Failed",
          data?.message ||
            data?.title ||
            data?.error ||
            response.data ||
            `Upload failed. HTTP ${status}`
        );
      }
    } catch (error) {
      console.log("BLOB UPLOAD ERROR:", error);

      Alert.alert(
        "Upload Error",
        error?.message || "Unable to upload course content."
      );
    } finally {
      setUploadingContent(false);
    }
  };

  // =====================================================
  // CLOSE UPLOAD MODAL
  // =====================================================

  const closeContentModal = () => {
    if (uploadingContent) return;

    Alert.alert(
      "Course Content Required",
      "Course Content is required for this course. Are you sure you want to close?",
      [
        {
          text: "Continue Uploading",
          style: "cancel",
        },
        {
          text: "Close",
          style: "destructive",
          onPress: () => {
            setShowContentModal(false);
            setSelectedCourse(null);
            setContentDescription("");
            setSelectedFiles([]);
          },
        },
      ]
    );
  };

  // =====================================================
  // UPDATE: OPEN EDIT MODAL
  // =====================================================

  const openEditContent = (item) => {
    setEditingContent(item);

    setEditTitle(item?.title || "");
    setEditDescription(item?.description || "");
    setEditFile(null);

    setShowEditModal(true);
  };

  // =====================================================
  // PICK REPLACEMENT FILE
  // =====================================================

  const pickReplacementFile = async () => {
    try {
      const results = await pick({
        type: [
          types.pdf,
          types.doc,
          types.docx,
          types.images,
        ],
        allowMultiSelection: false,
        allowVirtualFiles: false,
      });

      if (!results || results.length === 0) return;

      const preparedFiles = await preparePickedFiles(results);

      const file = preparedFiles[0];

      const validationError = validateFiles([file]);

      if (validationError) {
        Alert.alert("Invalid File", validationError);
        return;
      }

      setEditFile(file);
    } catch (error) {
      if (
        isErrorWithCode(error) &&
        error.code === errorCodes.OPERATION_CANCELED
      ) {
        return;
      }

      console.log("REPLACEMENT FILE PICKER ERROR:", error);

      Alert.alert(
        "File Error",
        error?.message || "Unable to select replacement file."
      );
    }
  };

  // =====================================================
  // UPDATE COURSE CONTENT
  //
  // PUT /Student/update-course-content/{contentId}
  //
  // Backend DTO:
  // title (optional)
  // description (optional)
  // file (optional - singular)
  // =====================================================

  const updateCourseContent = async () => {
    if (!editingContent?.content_id) {
      Alert.alert("Error", "Content information is missing.");
      return;
    }

    if (!editTitle.trim()) {
      Alert.alert("Required", "Title cannot be empty.");
      return;
    }

    if (editFile) {
      const validationError = validateFiles([editFile]);

      if (validationError) {
        Alert.alert("Invalid File", validationError);
        return;
      }
    }

    try {
      const token = await getToken();

      if (!token) return;

      setUpdatingContent(true);

      const url = `${BASE_URL}/Student/update-course-content/${editingContent.content_id}`;

      const formData = [
        {
          name: "title",
          data: editTitle.trim(),
        },
        {
          name: "description",
          data: editDescription.trim(),
        },
      ];

      // Update API uses "file" singular, not "files".
      if (editFile) {
        const filePath = editFile.uri.startsWith("file://")
          ? editFile.uri.replace("file://", "")
          : editFile.uri;

        formData.push({
          name: "file",
          filename: editFile.name,
          type:
            editFile.type ||
            getMimeTypeFromFileName(editFile.name),
          data: ReactNativeBlobUtil.wrap(filePath),
        });
      }

      const response = await ReactNativeBlobUtil.fetch(
        "PUT",
        url,
        {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
          "Content-Type": "multipart/form-data",
        },
        formData
      );

      const status = response.info().status;

      let data = {};

      try {
        data = response.data
          ? JSON.parse(response.data)
          : {};
      } catch (error) {
        console.log("UPDATE JSON PARSE ERROR:", error);
      }

      console.log("UPDATE CONTENT STATUS:", status);
      console.log("UPDATE CONTENT RESPONSE:", data);

      if (status >= 200 && status < 300) {
        Alert.alert(
          "Success",
          data?.message || "Course content updated successfully.",
          [
            {
              text: "OK",
              onPress: async () => {
                setShowEditModal(false);
                setEditingContent(null);
                setEditTitle("");
                setEditDescription("");
                setEditFile(null);

                if (selectedContentCourse) {
                  await fetchCourseContent(selectedContentCourse);
                }
              },
            },
          ]
        );
      } else {
        Alert.alert(
          "Update Failed",
          data?.message ||
            data?.title ||
            response.data ||
            `Update failed. HTTP ${status}`
        );
      }
    } catch (error) {
      console.log("UPDATE COURSE CONTENT ERROR:", error);

      Alert.alert(
        "Update Error",
        error?.message || "Unable to update course content."
      );
    } finally {
      setUpdatingContent(false);
    }
  };

  // =====================================================
  // CLOSE EDIT MODAL
  // =====================================================

  const closeEditModal = () => {
    if (updatingContent) return;

    setShowEditModal(false);
    setEditingContent(null);
    setEditTitle("");
    setEditDescription("");
    setEditFile(null);
  };

  // =====================================================
  // DELETE COURSE CONTENT
  //
  // DELETE /Student/delete-course-content/{contentId}
  // =====================================================

  const deleteCourseContent = (item) => {
    if (!item?.content_id) {
      Alert.alert("Error", "Content information is missing.");
      return;
    }

    Alert.alert(
      "Delete Course Content",
      `Are you sure you want to delete "${item.title || item.file_name}"?`,
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              setDeletingContentId(item.content_id);

              const token = await getToken();

              if (!token) return;

              const url = `${BASE_URL}/Student/delete-course-content/${item.content_id}`;

              const res = await apiFetch(url, {
                method: "DELETE",
                headers: {
                  Authorization: `Bearer ${token}`,
                  Accept: "application/json",
                },
              });

              const data = await readJsonResponse(res);

              console.log("DELETE CONTENT RESPONSE:", data);

              if (res.ok) {
                setCourseContent((previous) =>
                  previous.filter(
                    (content) =>
                      content.content_id !== item.content_id
                  )
                );

                Alert.alert(
                  "Success",
                  data?.message || "Course content deleted successfully."
                );
              } else {
                Alert.alert(
                  "Delete Failed",
                  data?.message || "Unable to delete course content."
                );
              }
            } catch (error) {
              console.log("DELETE COURSE CONTENT ERROR:", error);

              Alert.alert(
                "Delete Error",
                "Unable to connect to server."
              );
            } finally {
              setDeletingContentId(null);
            }
          },
        },
      ]
    );
  };

  // =====================================================
  // FILE NAME
  // =====================================================

  const getFileName = () => {
    if (!selectedFiles.length) return "No files selected";

    return `${selectedFiles.length} file(s) selected`;
  };

  // =====================================================
  // FORMAT DATE
  // =====================================================

  const formatDate = (dateValue) => {
    if (!dateValue) return "Date not available";

    try {
      const date = new Date(dateValue);

      if (Number.isNaN(date.getTime())) {
        return String(dateValue);
      }

      return date.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
    } catch {
      return String(dateValue);
    }
  };

  // =====================================================
  // FILE ICON
  // =====================================================

  const getFileIcon = (fileName) => {
    const name = String(fileName || "").toLowerCase();

    if (name.endsWith(".pdf")) return "picture-as-pdf";

    if (
      name.endsWith(".jpg") ||
      name.endsWith(".jpeg") ||
      name.endsWith(".png")
    ) {
      return "image";
    }

    if (name.endsWith(".doc") || name.endsWith(".docx")) {
      return "description";
    }

    return "insert-drive-file";
  };

  // =====================================================
  // RENDER COURSE CODES
  // =====================================================

  const renderCourseCodes = (course) => {
    const codes = getCourseCodes(course);

    if (codes.length === 0) {
      return (
        <Text style={styles.noCodesText}>
          No course code available
        </Text>
      );
    }

    return (
      <View style={styles.codesContainer}>
        {codes.map((code, index) => (
          <View
            key={code.course_code_id || index}
            style={styles.codeBox}
          >
            <View style={styles.codeHeader}>
              <Icon
                name="confirmation-number"
                size={14}
                color={PRIMARY}
              />

              <Text style={styles.courseCodeText}>
                {code.course_code || "Code not available"}
              </Text>
            </View>

            {code.institute ? (
              <Text style={styles.codeDetail}>
                Institute: {code.institute}
              </Text>
            ) : null}

            {code.program ? (
              <Text style={styles.codeDetail}>
                Program: {code.program}
              </Text>
            ) : null}

            {code.description ? (
              <Text style={styles.codeDescription}>
                {code.description}
              </Text>
            ) : null}
          </View>
        ))}
      </View>
    );
  };

  // =====================================================
  // UI
  // =====================================================

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar
        backgroundColor="#FFFFFF"
        barStyle="dark-content"
      />

      {/* HEADER */}

      <View style={styles.header}>
        <TouchableOpacity
          style={styles.iconButton}
          activeOpacity={0.7}
          onPress={() => navigation.navigate("StudentDrawer")}
        >
          <Icon name="menu" size={24} color="#1E293B" />
        </TouchableOpacity>

        <View style={styles.headerCenter}>
          <Image
            source={require("../../../assets/images/logo.png")}
            style={styles.logoImage}
          />

          <Text style={styles.logoText}>House of Tutor</Text>
        </View>

        <View style={{ width: 40 }} />
      </View>

      {/* =====================================================
          COURSE PLAN MODAL
      ===================================================== */}

      <Modal
        visible={!!planCourse}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!addingId) setPlanCourse(null);
        }}
      >
        <View style={styles.planOverlay}>
          <View style={styles.planContainer}>
            <Text style={styles.planHeading}>
              Choose your course plan
            </Text>

            <Text style={styles.planSubtitle}>
              {planCourse?.course_name} · 16 classes total
            </Text>

            {coursePlans.map((plan) => (
              <TouchableOpacity
                key={plan.key}
                disabled={!!addingId}
                onPress={() => setChosenPlan(plan.key)}
                accessibilityRole="radio"
                accessibilityState={{
                  checked: chosenPlan === plan.key,
                }}
                style={[
                  styles.planOption,
                  chosenPlan === plan.key && styles.selectedPlanOption,
                ]}
              >
                <Text style={styles.planOptionTitle}>
                  {plan.title}
                </Text>

                <Text style={styles.planOptionDescription}>
                  {plan.description}
                </Text>
              </TouchableOpacity>
            ))}

            <Text style={styles.planNote}>
              Your tutor and you must have enough matching weekly
              availability.
            </Text>

            <TouchableOpacity
              disabled={!chosenPlan || !!addingId}
              onPress={() => {
                const selectedPlan = coursePlans.find(
                  (plan) => plan.key === chosenPlan
                );
                if (planCourse && selectedPlan) {
                  openTopTutors(planCourse, selectedPlan);
                }
              }}
              style={[
                styles.topTutorsButton,
                (!chosenPlan || addingId) && styles.disabledButton,
              ]}
            >
              <Icon name="star" size={18} color={PRIMARY} />
              <Text style={styles.topTutorsButtonText}>
                View Top 5 Tutors
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              disabled={!chosenPlan || !!addingId}
              onPress={() => addCourse(planCourse, chosenPlan)}
              style={[
                styles.enrollButton,
                (!chosenPlan || addingId) && styles.disabledButton,
              ]}
            >
              {addingId ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.enrollButtonText}>
                  Enroll
                </Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              disabled={!!addingId}
              onPress={() => setPlanCourse(null)}
              style={styles.planCancel}
            >
              <Text style={styles.planCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* =====================================================
          MAIN CONTENT
      ===================================================== */}

      <View style={styles.content}>
        {!showCourses ? (
          <>
            <View style={styles.sectionHeader}>
              <View>
                <Text style={styles.pageTitle}>My Courses</Text>

                <Text style={styles.pageSubtitle}>
                  {myCourses.length}{" "}
                  {myCourses.length === 1 ? "course" : "courses"} currently
                  enrolled
                </Text>
              </View>
            </View>

            {loading ? (
              <View style={styles.loadingState}>
                <ActivityIndicator size="large" color={PRIMARY} />

                <Text style={styles.loadingText}>
                  Loading your courses...
                </Text>
              </View>
            ) : (
              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.scrollContent}
              >
                {myCourses.length > 0 ? (
                  myCourses.map((course, index) => (
                    <TouchableOpacity
                      key={course.course_id || index}
                      style={styles.courseCard}
                      activeOpacity={0.75}
                      onPress={() => fetchCourseContent(course)}
                    >
                      <View style={styles.courseIconBox}>
                        <Icon
                          name="class"
                          size={22}
                          color={PRIMARY}
                        />
                      </View>

                      <View style={styles.courseInfo}>
                        <Text style={styles.courseTitle}>
                          {course.course_name}
                        </Text>

                        <View style={styles.activeTag}>
                          <View style={styles.activeDot} />

                          <Text style={styles.activeTagText}>
                            Enrolled
                          </Text>
                        </View>

                        <Text style={styles.tapContentText}>
                          {course.selected_plan_type === "Accelerated"
                            ? "Fast track"
                            : "Normal"}
                          : {course.selected_duration_weeks} weeks ·{" "}
                          {course.selected_classes_per_week} class(es)/week
                        </Text>

                        <Text style={styles.tapContentText}>
                          Tap to view course content
                        </Text>
                      </View>

                      <Icon
                        name="chevron-right"
                        size={24}
                        color="#94A3B8"
                      />
                    </TouchableOpacity>
                  ))
                ) : (
                  <View style={styles.emptyCard}>
                    <View style={styles.emptyIconCircle}>
                      <Icon
                        name="menu-book"
                        size={36}
                        color="#94A3B8"
                      />
                    </View>

                    <Text style={styles.emptyTitle}>
                      No Courses Added Yet
                    </Text>

                    <Text style={styles.emptySubtitle}>
                      Tap the button below to browse available courses
                      and start learning.
                    </Text>
                  </View>
                )}
              </ScrollView>
            )}

            <TouchableOpacity
              style={styles.floatingBtn}
              activeOpacity={0.85}
              onPress={openCourseCatalog}
            >
              <Icon name="add" size={28} color="#FFFFFF" />

              <Text style={styles.floatingBtnText}>
                Add Course
              </Text>
            </TouchableOpacity>
          </>
        ) : (
          /* COURSE CATALOG */

          <View style={styles.catalogContainer}>
            <View style={styles.catalogHeader}>
              <View>
                <Text style={styles.pageTitle}>Course Catalog</Text>

                <Text style={styles.pageSubtitle}>
                  Search by course name or course code
                </Text>
              </View>

              <TouchableOpacity
                style={styles.closeButton}
                activeOpacity={0.7}
                onPress={() => {
                  setShowCourses(false);
                  setSearchQuery("");
                  setAvailableCourses([]);
                }}
              >
                <Icon name="close" size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            {/* SEARCH INPUT */}

            <View style={styles.searchBox}>
              <Icon
                name="search"
                size={20}
                color="#94A3B8"
                style={styles.searchIcon}
              />

              <TextInput
                style={styles.searchInput}
                placeholder="Search course name or code (e.g. OOP, CS201)"
                placeholderTextColor="#94A3B8"
                value={searchQuery}
                onChangeText={setSearchQuery}
                autoCorrect={false}
                returnKeyType="search"
              />

              {searchQuery.length > 0 && (
                <TouchableOpacity onPress={() => setSearchQuery("")}>
                  <Icon
                    name="cancel"
                    size={18}
                    color="#94A3B8"
                  />
                </TouchableOpacity>
              )}
            </View>

            <Text style={styles.searchHint}>
              Search supports partial course names and course codes.
            </Text>

            {loading ? (
              <View style={styles.loadingState}>
                <ActivityIndicator size="large" color={PRIMARY} />

                <Text style={styles.loadingText}>
                  Searching courses...
                </Text>
              </View>
            ) : (
              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.scrollContent}
                keyboardShouldPersistTaps="handled"
              >
                {availableCourses.length > 0 ? (
                  <>
                    <Text style={styles.resultCount}>
                      {availableCourses.length}{" "}
                      {availableCourses.length === 1
                        ? "course found"
                        : "courses found"}
                    </Text>

                    {availableCourses.map((course, index) => (
                      <View
                        key={course.course_id || index}
                        style={styles.availableCard}
                      >
                        <View style={styles.availableCardTop}>
                          <View style={styles.availableIconBox}>
                            <Icon
                              name="school"
                              size={22}
                              color="#0EA5E9"
                            />
                          </View>

                          <View style={styles.courseInfo}>
                            <Text style={styles.courseTitle}>
                              {course.course_name}
                            </Text>

                            <Text style={styles.availableSubtext}>
                              Course Content required after adding
                            </Text>
                          </View>

                          <TouchableOpacity
                            style={styles.addBtn}
                            activeOpacity={0.8}
                            disabled={addingId === course.course_id}
                            onPress={() => {
                              setChosenPlan(null);
                              setPlanCourse(course);
                            }}
                          >
                            {addingId === course.course_id ? (
                              <ActivityIndicator
                                size="small"
                                color="#FFFFFF"
                              />
                            ) : (
                              <>
                                <Icon
                                  name="add"
                                  size={16}
                                  color="#FFFFFF"
                                />

                                <Text style={styles.addBtnText}>
                                  Add
                                </Text>
                              </>
                            )}
                          </TouchableOpacity>
                        </View>

                        {renderCourseCodes(course)}
                      </View>
                    ))}
                  </>
                ) : (
                  <View style={styles.emptyCard}>
                    <View style={styles.emptyIconCircle}>
                      <Icon
                        name="search-off"
                        size={36}
                        color="#94A3B8"
                      />
                    </View>

                    <Text style={styles.emptyTitle}>
                      No Courses Found
                    </Text>

                    <Text style={styles.emptySubtitle}>
                      {searchQuery.trim()
                        ? `No courses found for "${searchQuery}". Try another course name or code.`
                        : "There are no additional courses available at this time."}
                    </Text>
                  </View>
                )}
              </ScrollView>
            )}
          </View>
        )}
      </View>

      {/* =====================================================
          UPLOAD COURSE CONTENT MODAL
      ===================================================== */}

      <Modal
        visible={showContentModal}
        animationType="slide"
        transparent
        onRequestClose={closeContentModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleArea}>
                <Text style={styles.modalTitle}>
                  Course Content
                </Text>

                <Text style={styles.modalSubtitle}>
                  Upload async lesson plan
                </Text>
              </View>

              <TouchableOpacity
                style={styles.modalCloseButton}
                disabled={uploadingContent}
                onPress={closeContentModal}
              >
                <Icon name="close" size={22} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.modalScrollContent}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.selectedCourseBox}>
                <View style={styles.selectedCourseIcon}>
                  <Icon name="school" size={22} color={PRIMARY} />
                </View>

                <View style={styles.selectedCourseInfo}>
                  <Text style={styles.selectedCourseLabel}>
                    Selected Course
                  </Text>

                  <Text style={styles.selectedCourseName}>
                    {selectedCourse?.course_name}
                  </Text>
                </View>
              </View>

              <View style={styles.requiredMessage}>
                <Icon
                  name="info-outline"
                  size={20}
                  color="#0284C7"
                />

                <Text style={styles.requiredMessageText}>
                  Upload one or multiple course content files. The title
                  of each file will automatically be generated from its
                  filename.
                </Text>
              </View>

              <Text style={styles.inputLabel}>
                Description
              </Text>

              <TextInput
                style={[
                  styles.textInput,
                  styles.descriptionInput,
                ]}
                placeholder="Enter a description for these files..."
                placeholderTextColor="#94A3B8"
                value={contentDescription}
                onChangeText={setContentDescription}
                multiline
                numberOfLines={4}
                textAlignVertical="top"
              />

              <Text style={styles.inputLabel}>
                Course Content Files *
              </Text>

              <TouchableOpacity
                style={styles.filePickerButton}
                activeOpacity={0.8}
                onPress={pickCourseContent}
                disabled={uploadingContent}
              >
                <View style={styles.fileIconBox}>
                  <Icon
                    name="cloud-upload"
                    size={24}
                    color={PRIMARY}
                  />
                </View>

                <View style={styles.filePickerInfo}>
                  <Text style={styles.filePickerTitle}>
                    Select Course Content
                  </Text>

                  <Text
                    style={styles.filePickerSubtitle}
                    numberOfLines={2}
                  >
                    {getFileName()}
                  </Text>
                </View>

                <Icon
                  name="attach-file"
                  size={22}
                  color="#64748B"
                />
              </TouchableOpacity>

              {/* SELECTED FILES */}

              {selectedFiles.length > 0 && (
                <View style={styles.selectedFilesContainer}>
                  <Text style={styles.selectedFilesHeading}>
                    Selected Files ({selectedFiles.length})
                  </Text>

                  {selectedFiles.map((file, index) => (
                    <View
                      key={`${file.name}_${index}`}
                      style={styles.selectedFileRow}
                    >
                      <Icon
                        name={getFileIcon(file.name)}
                        size={21}
                        color={PRIMARY}
                      />

                      <Text
                        style={styles.selectedFileName}
                        numberOfLines={2}
                      >
                        {file.name}
                      </Text>

                      <TouchableOpacity
                        disabled={uploadingContent}
                        onPress={() => removeSelectedFile(index)}
                      >
                        <Icon
                          name="close"
                          size={21}
                          color="#DC2626"
                        />
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}

              <Text style={styles.allowedFilesText}>
                Allowed: PDF, DOC, DOCX, JPG, JPEG, PNG. Maximum total
                upload size: 100 MB.
              </Text>

              <TouchableOpacity
                style={[
                  styles.uploadButton,
                  uploadingContent && styles.disabledButton,
                ]}
                activeOpacity={0.85}
                disabled={uploadingContent}
                onPress={uploadCourseContent}
              >
                {uploadingContent ? (
                  <>
                    <ActivityIndicator
                      size="small"
                      color="#FFFFFF"
                    />

                    <Text style={styles.uploadButtonText}>
                      Uploading...
                    </Text>
                  </>
                ) : (
                  <>
                    <Icon
                      name="cloud-upload"
                      size={20}
                      color="#FFFFFF"
                    />

                    <Text style={styles.uploadButtonText}>
                      Upload Course Content
                    </Text>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.cancelButton}
                disabled={uploadingContent}
                onPress={closeContentModal}
              >
                <Text style={styles.cancelButtonText}>
                  Cancel
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* =====================================================
          VIEW COURSE CONTENT MODAL
      ===================================================== */}

      <Modal
        visible={showCourseContentModal}
        animationType="slide"
        transparent
        onRequestClose={closeCourseContentModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.contentModalContainer}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleArea}>
                <Text style={styles.modalTitle}>
                  Course Content
                </Text>

                <Text style={styles.modalSubtitle}>
                  {selectedContentCourse?.course_name}
                </Text>
              </View>

              <TouchableOpacity
                style={styles.modalCloseButton}
                onPress={closeCourseContentModal}
                disabled={
                  loadingCourseContent ||
                  !!deletingContentId ||
                  updatingContent
                }
              >
                <Icon name="close" size={22} color="#64748B" />
              </TouchableOpacity>
            </View>

            {loadingCourseContent ? (
              <View style={styles.contentLoading}>
                <ActivityIndicator
                  size="large"
                  color={PRIMARY}
                />

                <Text style={styles.loadingText}>
                  Loading course content...
                </Text>
              </View>
            ) : (
              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.contentList}
              >
                {courseContent.length > 0 ? (
                  <>
                    <View style={styles.contentCountBox}>
                      <Icon
                        name="library-books"
                        size={20}
                        color={PRIMARY}
                      />

                      <Text style={styles.contentCountText}>
                        {courseContent.length}{" "}
                        {courseContent.length === 1
                          ? "content"
                          : "contents"}{" "}
                        uploaded
                      </Text>
                    </View>

                    {courseContent.map((item, index) => (
                      <View
                        key={item.content_id || index}
                        style={styles.contentCard}
                      >
                        <View style={styles.contentCardTop}>
                          <View style={styles.contentFileIcon}>
                            <Icon
                              name={getFileIcon(item.file_name)}
                              size={26}
                              color={PRIMARY}
                            />
                          </View>

                          <View style={styles.contentInfo}>
                            <Text style={styles.contentTitle}>
                              {item.title || "Untitled"}
                            </Text>

                            {item.description ? (
                              <Text style={styles.contentDescription}>
                                {item.description}
                              </Text>
                            ) : null}

                            <View style={styles.fileNameRow}>
                              <Icon
                                name="attach-file"
                                size={14}
                                color="#64748B"
                              />

                              <Text
                                style={styles.contentFileName}
                                numberOfLines={2}
                              >
                                {item.file_name || "Course content file"}
                              </Text>
                            </View>

                            <View style={styles.dateRow}>
                              <Icon
                                name="calendar-today"
                                size={13}
                                color="#94A3B8"
                              />

                              <Text style={styles.contentDate}>
                                Uploaded: {formatDate(item.uploaded_date)}
                              </Text>
                            </View>
                          </View>
                        </View>

                        {/* OPEN FILE */}

                        <TouchableOpacity
                          style={styles.openFileButton}
                          activeOpacity={0.8}
                          onPress={() => openCourseContentFile(item)}
                        >
                          <Icon
                            name="open-in-new"
                            size={18}
                            color="#FFFFFF"
                          />

                          <Text style={styles.openFileText}>
                            Open File
                          </Text>
                        </TouchableOpacity>

                        {/* EDIT AND DELETE */}

                        <View style={styles.contentActions}>
                          <TouchableOpacity
                            style={styles.editContentButton}
                            disabled={
                              !!deletingContentId ||
                              updatingContent
                            }
                            onPress={() => openEditContent(item)}
                          >
                            <Icon
                              name="edit"
                              size={17}
                              color="#FFFFFF"
                            />

                            <Text style={styles.actionButtonText}>
                              Edit
                            </Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={styles.deleteContentButton}
                            disabled={
                              !!deletingContentId ||
                              updatingContent
                            }
                            onPress={() => deleteCourseContent(item)}
                          >
                            {deletingContentId === item.content_id ? (
                              <ActivityIndicator
                                size="small"
                                color="#FFFFFF"
                              />
                            ) : (
                              <>
                                <Icon
                                  name="delete"
                                  size={17}
                                  color="#FFFFFF"
                                />

                                <Text style={styles.actionButtonText}>
                                  Delete
                                </Text>
                              </>
                            )}
                          </TouchableOpacity>
                        </View>
                      </View>
                    ))}
                  </>
                ) : (
                  <View style={styles.noContentBox}>
                    <View style={styles.noContentIcon}>
                      <Icon
                        name="folder-open"
                        size={40}
                        color="#94A3B8"
                      />
                    </View>

                    <Text style={styles.noContentTitle}>
                      No Course Content
                    </Text>

                    <Text style={styles.noContentText}>
                      No course content or async lesson plan has been
                      uploaded for this course yet.
                    </Text>
                  </View>
                )}
              </ScrollView>
            )}

            <TouchableOpacity
              style={styles.contentCloseButton}
              onPress={closeCourseContentModal}
              disabled={
                loadingCourseContent ||
                !!deletingContentId ||
                updatingContent
              }
            >
              <Text style={styles.contentCloseButtonText}>
                Close
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* =====================================================
          EDIT COURSE CONTENT MODAL
      ===================================================== */}

      <Modal
        visible={showEditModal}
        animationType="slide"
        transparent
        onRequestClose={closeEditModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleArea}>
                <Text style={styles.modalTitle}>
                  Edit Course Content
                </Text>

                <Text style={styles.modalSubtitle}>
                  Update title, description or replace file
                </Text>
              </View>

              <TouchableOpacity
                style={styles.modalCloseButton}
                disabled={updatingContent}
                onPress={closeEditModal}
              >
                <Icon name="close" size={22} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.modalScrollContent}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={styles.inputLabel}>
                Content Title *
              </Text>

              <TextInput
                style={styles.textInput}
                placeholder="Enter content title"
                placeholderTextColor="#94A3B8"
                value={editTitle}
                onChangeText={setEditTitle}
              />

              <Text style={styles.inputLabel}>
                Description
              </Text>

              <TextInput
                style={[
                  styles.textInput,
                  styles.descriptionInput,
                ]}
                placeholder="Enter description..."
                placeholderTextColor="#94A3B8"
                value={editDescription}
                onChangeText={setEditDescription}
                multiline
                numberOfLines={4}
                textAlignVertical="top"
              />

              <Text style={styles.inputLabel}>
                Current File
              </Text>

              <View style={styles.currentFileBox}>
                <Icon
                  name={getFileIcon(editingContent?.file_name)}
                  size={23}
                  color={PRIMARY}
                />

                <Text
                  style={styles.currentFileName}
                  numberOfLines={2}
                >
                  {editingContent?.file_name || "No file"}
                </Text>
              </View>

              <Text style={styles.inputLabel}>
                Replace File (Optional)
              </Text>

              <TouchableOpacity
                style={styles.filePickerButton}
                onPress={pickReplacementFile}
                disabled={updatingContent}
              >
                <View style={styles.fileIconBox}>
                  <Icon
                    name="attach-file"
                    size={24}
                    color={PRIMARY}
                  />
                </View>

                <View style={styles.filePickerInfo}>
                  <Text style={styles.filePickerTitle}>
                    {editFile ? "Replacement Selected" : "Select New File"}
                  </Text>

                  <Text
                    style={styles.filePickerSubtitle}
                    numberOfLines={2}
                  >
                    {editFile?.name || "Keep current file"}
                  </Text>
                </View>

                <Icon
                  name="chevron-right"
                  size={22}
                  color="#64748B"
                />
              </TouchableOpacity>

              {editFile ? (
                <TouchableOpacity
                  style={styles.removeReplacementButton}
                  onPress={() => setEditFile(null)}
                  disabled={updatingContent}
                >
                  <Icon
                    name="close"
                    size={16}
                    color="#DC2626"
                  />

                  <Text style={styles.removeReplacementText}>
                    Remove replacement selection
                  </Text>
                </TouchableOpacity>
              ) : null}

              <Text style={styles.allowedFilesText}>
                Allowed: PDF, DOC, DOCX, JPG, JPEG, PNG. Maximum file
                size: 100 MB.
              </Text>

              <TouchableOpacity
                style={[
                  styles.uploadButton,
                  updatingContent && styles.disabledButton,
                ]}
                disabled={updatingContent}
                onPress={updateCourseContent}
              >
                {updatingContent ? (
                  <>
                    <ActivityIndicator
                      size="small"
                      color="#FFFFFF"
                    />

                    <Text style={styles.uploadButtonText}>
                      Updating...
                    </Text>
                  </>
                ) : (
                  <>
                    <Icon
                      name="save"
                      size={20}
                      color="#FFFFFF"
                    />

                    <Text style={styles.uploadButtonText}>
                      Save Changes
                    </Text>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.cancelButton}
                onPress={closeEditModal}
                disabled={updatingContent}
              >
                <Text style={styles.cancelButtonText}>
                  Cancel
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* =====================================================
          BOTTOM NAVIGATION
      ===================================================== */}

      <View style={styles.bottomNav}>
        <TouchableOpacity
          style={styles.navItem}
          activeOpacity={0.7}
          onPress={() => navigation.navigate("StudentHome")}
        >
          <Icon
            name="calendar-today"
            size={22}
            color="#94A3B8"
          />

          <Text style={styles.navText}>Schedule</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          activeOpacity={0.7}
        >
          <View style={styles.activeNavIndicator}>
            <Icon
              name="library-add"
              size={22}
              color={PRIMARY}
            />

            <Text style={styles.navTextActive}>
              Add Courses
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          activeOpacity={0.7}
          onPress={() => navigation.navigate("StudentCourses")}
        >
          <Icon
            name="menu-book"
            size={22}
            color="#94A3B8"
          />

          <Text style={styles.navText}>Courses</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          activeOpacity={0.7}
          onPress={() => navigation.navigate("StudentAllClasses")}
        >
          <Icon
            name="school"
            size={22}
            color="#94A3B8"
          />

          <Text style={styles.navText}>Classes</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

export default StudentAddCourses;

// =====================================================
// STYLES
// =====================================================

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },

  header: {
    height: 60,
    backgroundColor: "#FFFFFF",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },

  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: "#F8FAFC",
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
    resizeMode: "contain",
    marginRight: 8,
  },

  logoText: {
    fontSize: 16,
    fontWeight: "700",
    color: PRIMARY,
    letterSpacing: -0.3,
  },

  content: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 20,
  },

  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },

  pageTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: "#0F172A",
    letterSpacing: -0.5,
  },

  pageSubtitle: {
    fontSize: 13,
    color: "#64748B",
    marginTop: 2,
  },

  scrollContent: {
    paddingBottom: 120,
  },

  loadingState: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 60,
  },

  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: "#64748B",
    fontWeight: "500",
  },

  courseCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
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

  courseIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: "#EEF2FF",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 14,
  },

  courseInfo: {
    flex: 1,
  },

  courseTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1E293B",
  },

  activeTag: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 4,
  },

  activeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#10B981",
    marginRight: 6,
  },

  activeTagText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#10B981",
  },

  tapContentText: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 5,
  },

  catalogContainer: {
    flex: 1,
  },

  catalogHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 16,
  },

  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#E2E8F0",
    justifyContent: "center",
    alignItems: "center",
  },

  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 48,
    marginBottom: 5,
  },

  searchIcon: {
    marginRight: 8,
  },

  searchInput: {
    flex: 1,
    fontSize: 14,
    color: "#0F172A",
  },

  searchHint: {
    color: "#94A3B8",
    fontSize: 11,
    marginBottom: 12,
  },

  resultCount: {
    fontSize: 12,
    fontWeight: "700",
    color: "#64748B",
    marginBottom: 10,
  },

  availableCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },

  availableCardTop: {
    flexDirection: "row",
    alignItems: "center",
  },

  availableIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: "#F0F9FF",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },

  availableSubtext: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 3,
  },

  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: PRIMARY,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    minWidth: 70,
    justifyContent: "center",
  },

  addBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
    marginLeft: 2,
  },

  codesContainer: {
    marginTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
    paddingTop: 10,
  },

  codeBox: {
    backgroundColor: "#F8FAFC",
    borderRadius: 9,
    padding: 10,
    marginBottom: 7,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },

  codeHeader: {
    flexDirection: "row",
    alignItems: "center",
  },

  courseCodeText: {
    fontSize: 13,
    fontWeight: "800",
    color: PRIMARY,
    marginLeft: 6,
  },

  codeDetail: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 4,
  },

  codeDescription: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 5,
    lineHeight: 16,
  },

  noCodesText: {
    fontSize: 11,
    color: "#94A3B8",
    marginTop: 10,
  },

  emptyCard: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 48,
    paddingHorizontal: 24,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    marginTop: 10,
  },

  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#F1F5F9",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 14,
  },

  emptyTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1E293B",
  },

  emptySubtitle: {
    fontSize: 13,
    color: "#64748B",
    textAlign: "center",
    marginTop: 6,
    lineHeight: 18,
  },

  floatingBtn: {
    position: "absolute",
    right: 20,
    bottom: 80,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: PRIMARY,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 30,
    ...Platform.select({
      ios: {
        shadowColor: PRIMARY,
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.35,
        shadowRadius: 10,
      },
      android: {
        elevation: 8,
      },
    }),
  },

  floatingBtnText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 14,
    marginLeft: 6,
  },

  // COURSE PLAN MODAL

  planOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    padding: 22,
  },

  planContainer: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 20,
  },

  planHeading: {
    fontSize: 20,
    fontWeight: "700",
    color: "#1E293B",
  },

  planSubtitle: {
    color: "#64748B",
    marginTop: 5,
    marginBottom: 14,
  },

  planOption: {
    borderWidth: 2,
    borderColor: "#E2E8F0",
    borderRadius: 10,
    padding: 12,
    marginBottom: 9,
  },

  selectedPlanOption: {
    borderColor: PRIMARY,
    backgroundColor: "#F0FDFA",
  },

  planOptionTitle: {
    color: "#1E293B",
    fontWeight: "700",
  },

  planOptionDescription: {
    color: "#475569",
    marginTop: 3,
  },

  planNote: {
    color: "#64748B",
    fontSize: 12,
    marginBottom: 12,
  },

  topTutorsButton: {
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: PRIMARY,
    backgroundColor: "#F0FDFA",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },

  topTutorsButtonText: {
    color: PRIMARY,
    fontWeight: "700",
    marginLeft: 7,
  },

  enrollButton: {
    backgroundColor: PRIMARY,
    borderRadius: 10,
    padding: 13,
    alignItems: "center",
  },

  enrollButtonText: {
    color: "#FFFFFF",
    fontWeight: "700",
  },

  planCancel: {
    padding: 12,
    alignItems: "center",
  },

  planCancelText: {
    color: "#64748B",
  },

  // MODALS

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.55)",
    justifyContent: "flex-end",
  },

  modalContainer: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: "92%",
    paddingTop: 8,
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

  modalTitleArea: {
    flex: 1,
  },

  modalTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#0F172A",
  },

  modalSubtitle: {
    fontSize: 13,
    color: "#64748B",
    marginTop: 3,
  },

  modalCloseButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#F1F5F9",
    justifyContent: "center",
    alignItems: "center",
  },

  modalScrollContent: {
    padding: 20,
    paddingBottom: 40,
  },

  selectedCourseBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    marginBottom: 14,
  },

  selectedCourseIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: "#EEF2FF",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },

  selectedCourseInfo: {
    flex: 1,
  },

  selectedCourseLabel: {
    fontSize: 11,
    color: "#64748B",
    fontWeight: "600",
    marginBottom: 3,
  },

  selectedCourseName: {
    fontSize: 16,
    color: "#0F172A",
    fontWeight: "800",
  },

  requiredMessage: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F0F9FF",
    borderWidth: 1,
    borderColor: "#BAE6FD",
    borderRadius: 12,
    padding: 12,
    marginBottom: 18,
  },

  requiredMessageText: {
    flex: 1,
    fontSize: 12,
    color: "#0369A1",
    marginLeft: 8,
    lineHeight: 18,
    fontWeight: "500",
  },

  inputLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: "#334155",
    marginBottom: 7,
    marginTop: 4,
  },

  textInput: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 10,
    paddingHorizontal: 14,
    fontSize: 14,
    color: "#0F172A",
    backgroundColor: "#FFFFFF",
    marginBottom: 14,
  },

  descriptionInput: {
    height: 100,
    paddingTop: 12,
    textAlignVertical: "top",
  },

  filePickerButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderStyle: "dashed",
    borderRadius: 12,
    padding: 12,
    minHeight: 70,
  },

  fileIconBox: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: "#EEF2FF",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },

  filePickerInfo: {
    flex: 1,
  },

  filePickerTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1E293B",
  },

  filePickerSubtitle: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 3,
  },

  selectedFilesContainer: {
    marginTop: 14,
    padding: 12,
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },

  selectedFilesHeading: {
    fontSize: 13,
    fontWeight: "700",
    color: "#334155",
    marginBottom: 8,
  },

  selectedFileRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },

  selectedFileName: {
    flex: 1,
    fontSize: 12,
    color: "#475569",
    marginHorizontal: 9,
  },

  allowedFilesText: {
    fontSize: 11,
    color: "#94A3B8",
    marginTop: 7,
    marginBottom: 20,
    lineHeight: 17,
  },

  uploadButton: {
    height: 50,
    borderRadius: 12,
    backgroundColor: PRIMARY,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
  },

  disabledButton: {
    opacity: 0.7,
  },

  uploadButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
    marginLeft: 8,
  },

  cancelButton: {
    height: 48,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 8,
  },

  cancelButtonText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#64748B",
  },

  // VIEW CONTENT MODAL

  contentModalContainer: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: "90%",
    minHeight: "55%",
  },

  contentLoading: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    minHeight: 300,
  },

  contentList: {
    padding: 20,
    paddingBottom: 100,
  },

  contentCountBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#EEF2FF",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 14,
  },

  contentCountText: {
    fontSize: 13,
    fontWeight: "700",
    color: PRIMARY,
    marginLeft: 8,
  },

  contentCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
  },

  contentCardTop: {
    flexDirection: "row",
    alignItems: "flex-start",
  },

  contentFileIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: "#EEF2FF",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },

  contentInfo: {
    flex: 1,
  },

  contentTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A",
    marginBottom: 6,
  },

  contentDescription: {
    fontSize: 13,
    color: "#64748B",
    lineHeight: 19,
    marginBottom: 9,
  },

  fileNameRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginTop: 3,
  },

  contentFileName: {
    flex: 1,
    fontSize: 12,
    color: "#475569",
    marginLeft: 5,
  },

  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 7,
  },

  contentDate: {
    fontSize: 11,
    color: "#94A3B8",
    marginLeft: 5,
  },

  openFileButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: PRIMARY,
    borderRadius: 10,
    paddingVertical: 11,
    marginTop: 12,
  },

  openFileText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
    marginLeft: 6,
  },

  contentActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 10,
  },

  editContentButton: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#0284C7",
    borderRadius: 10,
    paddingVertical: 11,
  },

  deleteContentButton: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#DC2626",
    borderRadius: 10,
    paddingVertical: 11,
  },

  actionButtonText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
    marginLeft: 6,
  },

  noContentBox: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 25,
    paddingVertical: 55,
  },

  noContentIcon: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: "#F1F5F9",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
  },

  noContentTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#1E293B",
  },

  noContentText: {
    fontSize: 13,
    color: "#64748B",
    textAlign: "center",
    lineHeight: 19,
    marginTop: 7,
  },

  contentCloseButton: {
    position: "absolute",
    bottom: 15,
    left: 20,
    right: 20,
    height: 48,
    borderRadius: 12,
    backgroundColor: "#F1F5F9",
    justifyContent: "center",
    alignItems: "center",
  },

  contentCloseButtonText: {
    fontSize: 14,
    fontWeight: "800",
    color: "#475569",
  },

  // EDIT MODAL

  currentFileBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 10,
    padding: 12,
    marginBottom: 15,
  },

  currentFileName: {
    flex: 1,
    fontSize: 13,
    color: "#475569",
    marginLeft: 10,
  },

  removeReplacementButton: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    marginTop: 10,
    paddingVertical: 5,
  },

  removeReplacementText: {
    color: "#DC2626",
    fontSize: 12,
    fontWeight: "600",
    marginLeft: 5,
  },

  // BOTTOM NAVIGATION

  bottomNav: {
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    height: 64,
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
    alignItems: "center",
    justifyContent: "center",
  },

  activeNavIndicator: {
    alignItems: "center",
  },

  navText: {
    fontSize: 11,
    color: "#94A3B8",
    fontWeight: "500",
    marginTop: 3,
  },

  navTextActive: {
    fontSize: 11,
    color: PRIMARY,
    fontWeight: "700",
    marginTop: 3,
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
//   TextInput,
//   StatusBar,
//   Platform,
//   ActivityIndicator,
//   Modal,
//   Linking,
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
// const MAX_UPLOAD_SIZE = 100 * 1024 * 1024;

// const ALLOWED_EXTENSIONS = [
//   ".pdf",
//   ".doc",
//   ".docx",
//   ".jpg",
//   ".jpeg",
//   ".png",
// ];

// const StudentAddCourses = ({ navigation }) => {
//   // =====================================================
//   // COURSES
//   // =====================================================

//   const [myCourses, setMyCourses] = useState([]);
//   const [availableCourses, setAvailableCourses] = useState([]);

//   const [showCourses, setShowCourses] = useState(false);
//   const [searchQuery, setSearchQuery] = useState("");

//   const [loading, setLoading] = useState(false);
//   const [addingId, setAddingId] = useState(null);

//   const [planCourse, setPlanCourse] = useState(null);
//   const [chosenPlan, setChosenPlan] = useState(null);

//   const coursePlans = [
//     {
//       key: "normal",
//       title: "Normal",
//       description: "16 weeks · 1 class per week",
//     },
//     {
//       key: "fast8",
//       title: "Fast track",
//       description: "8 weeks · 2 classes per week",
//     },
//     {
//       key: "fast4",
//       title: "Fast track",
//       description: "4 weeks · 4 classes per week",
//     },
//   ];

//   // =====================================================
//   // UPLOAD COURSE CONTENT
//   // =====================================================

//   const [showContentModal, setShowContentModal] = useState(false);
//   const [selectedCourse, setSelectedCourse] = useState(null);

//   const [contentDescription, setContentDescription] = useState("");
//   const [selectedFiles, setSelectedFiles] = useState([]);
//   const [uploadingContent, setUploadingContent] = useState(false);

//   // =====================================================
//   // VIEW COURSE CONTENT
//   // =====================================================

//   const [showCourseContentModal, setShowCourseContentModal] =
//     useState(false);

//   const [courseContent, setCourseContent] = useState([]);
//   const [selectedContentCourse, setSelectedContentCourse] = useState(null);
//   const [loadingCourseContent, setLoadingCourseContent] = useState(false);

//   // =====================================================
//   // UPDATE COURSE CONTENT
//   // =====================================================

//   const [showEditModal, setShowEditModal] = useState(false);
//   const [editingContent, setEditingContent] = useState(null);

//   const [editTitle, setEditTitle] = useState("");
//   const [editDescription, setEditDescription] = useState("");
//   const [editFile, setEditFile] = useState(null);
//   const [updatingContent, setUpdatingContent] = useState(false);

//   // =====================================================
//   // DELETE COURSE CONTENT
//   // =====================================================

//   const [deletingContentId, setDeletingContentId] = useState(null);

//   // =====================================================
//   // INITIAL LOAD
//   // =====================================================

//   useEffect(() => {
//     fetchMyCourses();
//   }, []);

//   // =====================================================
//   // GET TOKEN
//   // =====================================================

//   const getToken = async () => {
//     const token = await AsyncStorage.getItem("token");

//     if (!token) {
//       Alert.alert(
//         "Login Required",
//         "Your login session has expired. Please login again."
//       );

//       return null;
//     }

//     return token;
//   };

//   // =====================================================
//   // SAFE JSON RESPONSE
//   // =====================================================

//   const readJsonResponse = async (response) => {
//     try {
//       return await response.json();
//     } catch {
//       return {};
//     }
//   };

//   // =====================================================
//   // FETCH MY COURSES
//   // =====================================================

//   const fetchMyCourses = async () => {
//     try {
//       setLoading(true);

//       const token = await getToken();

//       if (!token) return;

//       const res = await apiFetch(
//         `${BASE_URL}/Student/my-courses-for-student-add-courses`,
//         {
//           method: "GET",
//           headers: {
//             Authorization: `Bearer ${token}`,
//             Accept: "application/json",
//           },
//         }
//       );

//       const data = await readJsonResponse(res);

//       console.log("MY COURSES RESPONSE:", data);

//       if (res.ok) {
//         const courses = Array.isArray(data)
//           ? data
//           : Array.isArray(data?.data)
//           ? data.data
//           : [];

//         setMyCourses(courses);
//       } else {
//         Alert.alert(
//           "Error",
//           data?.message || "Unable to fetch your courses."
//         );
//       }
//     } catch (error) {
//       console.log("FETCH MY COURSES ERROR:", error);

//       Alert.alert("Network Error", "Unable to connect to server.");
//     } finally {
//       setLoading(false);
//     }
//   };

//   // =====================================================
//   // OPEN COURSE CATALOG
//   // =====================================================

//   const openCourseCatalog = () => {
//     setSearchQuery("");
//     setAvailableCourses([]);
//     setShowCourses(true);
//   };

//   // =====================================================
//   // FETCH COURSES FROM BACKEND
//   // GET /Student/all-courses?search=
//   // =====================================================

//   const fetchAllCourses = async (search = "") => {
//     try {
//       setLoading(true);

//       const token = await getToken();

//       if (!token) {
//         setShowCourses(false);
//         return;
//       }

//       const trimmedSearch = search.trim();

//       const url = trimmedSearch
//         ? `${BASE_URL}/Student/all-courses?search=${encodeURIComponent(
//             trimmedSearch
//           )}`
//         : `${BASE_URL}/Student/all-courses`;

//       const res = await apiFetch(url, {
//         method: "GET",
//         headers: {
//           Authorization: `Bearer ${token}`,
//           Accept: "application/json",
//         },
//       });

//       const responseData = await readJsonResponse(res);

//       console.log("ALL COURSES RESPONSE:", responseData);

//       if (res.ok && responseData?.success !== false) {
//         const courses = Array.isArray(responseData?.data)
//           ? responseData.data
//           : Array.isArray(responseData)
//           ? responseData
//           : [];

//         setAvailableCourses(courses);
//       } else {
//         setAvailableCourses([]);

//         Alert.alert(
//           "Error",
//           responseData?.message || "Unable to load courses."
//         );
//       }
//     } catch (error) {
//       console.log("FETCH ALL COURSES ERROR:", error);

//       setAvailableCourses([]);

//       Alert.alert("Network Error", "Unable to connect to server.");
//     } finally {
//       setLoading(false);
//     }
//   };

//   // =====================================================
//   // SERVER SEARCH WITH DEBOUNCE
//   // =====================================================

//   useEffect(() => {
//     if (!showCourses) return;

//     const timer = setTimeout(() => {
//       fetchAllCourses(searchQuery);
//     }, 400);

//     return () => clearTimeout(timer);
//   }, [searchQuery, showCourses]);

//   // =====================================================
//   // COURSE CODES
//   // =====================================================

//   const getCourseCodes = (course) => {
//     if (!Array.isArray(course?.course_codes)) return [];

//     return course.course_codes;
//   };

//   // =====================================================
//   // FETCH COURSE CONTENT
//   // GET /Student/my-course-content/{courseId}
//   // =====================================================

//   const fetchCourseContent = async (course) => {
//     if (!course?.course_id) {
//       Alert.alert("Error", "Course information is missing.");
//       return;
//     }

//     setSelectedContentCourse(course);
//     setCourseContent([]);
//     setShowCourseContentModal(true);
//     setLoadingCourseContent(true);

//     try {
//       const token = await getToken();

//       if (!token) {
//         setShowCourseContentModal(false);
//         return;
//       }

//       const url = `${BASE_URL}/Student/my-course-content/${course.course_id}`;

//       const res = await apiFetch(url, {
//         method: "GET",
//         headers: {
//           Authorization: `Bearer ${token}`,
//           Accept: "application/json",
//         },
//       });

//       const data = await readJsonResponse(res);

//       console.log("COURSE CONTENT RESPONSE:", data);

//       if (res.ok) {
//         const content = Array.isArray(data?.data)
//           ? data.data
//           : Array.isArray(data)
//           ? data
//           : [];

//         setCourseContent(content);
//       } else {
//         setCourseContent([]);

//         Alert.alert(
//           "Error",
//           data?.message || "Unable to fetch course content."
//         );
//       }
//     } catch (error) {
//       console.log("FETCH COURSE CONTENT ERROR:", error);

//       setCourseContent([]);

//       Alert.alert(
//         "Network Error",
//         "Unable to connect to server while fetching course content."
//       );
//     } finally {
//       setLoadingCourseContent(false);
//     }
//   };

//   // =====================================================
//   // GET FILE URL
//   // =====================================================

//   const getFileUrl = (filePath) => {
//     if (!filePath) return null;

//     if (
//       filePath.startsWith("http://") ||
//       filePath.startsWith("https://")
//     ) {
//       return filePath;
//     }

//     const cleanPath = filePath.replace(/^\/+/, "");
//     const serverRoot = BASE_URL.replace(/\/api\/?$/i, "");

//     return `${serverRoot}/${cleanPath}`;
//   };

//   // =====================================================
//   // OPEN COURSE CONTENT FILE
//   // =====================================================

//   const openCourseContentFile = async (content) => {
//     try {
//       const filePath = content?.file_path;

//       if (!filePath) {
//         Alert.alert("File Not Found", "File path is not available.");
//         return;
//       }

//       const fileUrl = getFileUrl(filePath);

//       if (!fileUrl) {
//         Alert.alert("File Error", "Unable to create file URL.");
//         return;
//       }

//       const supported = await Linking.canOpenURL(fileUrl);

//       if (!supported) {
//         Alert.alert(
//           "Unable to Open",
//           "This file cannot be opened on your device."
//         );

//         return;
//       }

//       await Linking.openURL(fileUrl);
//     } catch (error) {
//       console.log("OPEN FILE ERROR:", error);

//       Alert.alert("File Error", "Unable to open course content file.");
//     }
//   };

//   // =====================================================
//   // CLOSE COURSE CONTENT MODAL
//   // =====================================================

//   const closeCourseContentModal = () => {
//     if (loadingCourseContent || updatingContent || deletingContentId) {
//       return;
//     }

//     setShowCourseContentModal(false);
//     setSelectedContentCourse(null);
//     setCourseContent([]);
//   };

//   // =====================================================
//   // ADD COURSE
//   // =====================================================

//   const addCourse = async (course, planKey) => {
//     if (!planKey) {
//       Alert.alert(
//         "Choose a plan",
//         "Select a course plan before enrolling."
//       );

//       return;
//     }

//     if (!course?.course_id) {
//       Alert.alert("Error", "Invalid course information.");
//       return;
//     }

//     try {
//       setAddingId(course.course_id);

//       const token = await getToken();

//       if (!token) return;

//       const res = await apiFetch(`${BASE_URL}/Student/add-courses`, {
//         method: "POST",
//         headers: {
//           "Content-Type": "application/json",
//           Authorization: `Bearer ${token}`,
//           Accept: "application/json",
//         },
//         body: JSON.stringify({
//           courseIds: [course.course_id],
//           planKey,
//         }),
//       });

//       const data = await readJsonResponse(res);

//       console.log("ADD COURSE RESPONSE:", data);

//       if (res.ok) {
//         setPlanCourse(null);
//         setChosenPlan(null);
//         setSelectedCourse(course);

//         setContentDescription("");
//         setSelectedFiles([]);

//         setShowCourses(false);
//         setAvailableCourses([]);
//         setSearchQuery("");

//         setShowContentModal(true);

//         await fetchMyCourses();
//       } else {
//         Alert.alert(
//           "Error",
//           data?.message || "Unable to add course."
//         );
//       }
//     } catch (error) {
//       console.log("ADD COURSE ERROR:", error);

//       Alert.alert("Error", "Unable to connect to server.");
//     } finally {
//       setAddingId(null);
//     }
//   };

//   // =====================================================
//   // MIME TYPE
//   // =====================================================

//   const getMimeTypeFromFileName = (fileName) => {
//     if (!fileName) return "application/octet-stream";

//     const extension = fileName.split(".").pop()?.toLowerCase();

//     switch (extension) {
//       case "pdf":
//         return "application/pdf";

//       case "doc":
//         return "application/msword";

//       case "docx":
//         return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

//       case "jpg":
//       case "jpeg":
//         return "image/jpeg";

//       case "png":
//         return "image/png";

//       default:
//         return "application/octet-stream";
//     }
//   };

//   // =====================================================
//   // GET FILE EXTENSION
//   // =====================================================

//   const getFileExtension = (fileName) => {
//     const index = String(fileName || "").lastIndexOf(".");

//     return index >= 0
//       ? String(fileName).substring(index).toLowerCase()
//       : "";
//   };

//   // =====================================================
//   // VALIDATE SELECTED FILES
//   // =====================================================

//   const validateFiles = (files) => {
//     if (!files || files.length === 0) {
//       return "Please select at least one file.";
//     }

//     let totalSize = 0;

//     for (const file of files) {
//       if (!file?.uri) {
//         return "One of the selected files has an invalid URI.";
//       }

//       if (!file.name) {
//         return "One of the selected files has no filename.";
//       }

//       const extension = getFileExtension(file.name);

//       if (!ALLOWED_EXTENSIONS.includes(extension)) {
//         return `${file.name} has an invalid file format.`;
//       }

//       if (file.size > MAX_UPLOAD_SIZE) {
//         return `${file.name} exceeds the 100 MB limit.`;
//       }

//       totalSize += Number(file.size || 0);
//     }

//     if (totalSize > MAX_UPLOAD_SIZE) {
//       return "Total upload size cannot exceed 100 MB.";
//     }

//     return null;
//   };

//   // =====================================================
//   // PREPARE FILES USING DOCUMENT PICKER
//   // =====================================================

//   const preparePickedFiles = async (results) => {
//     const copyResults = await keepLocalCopy({
//       files: results.map((file, index) => ({
//         uri: file.uri,
//         fileName: file.name || `course_content_${Date.now()}_${index}`,
//       })),
//       destination: "cachesDirectory",
//     });

//     const preparedFiles = [];

//     for (let i = 0; i < copyResults.length; i++) {
//       const copyResult = copyResults[i];
//       const originalFile = results[i];

//       if (!copyResult || copyResult.status !== "success") {
//         throw new Error(
//           copyResult?.copyError || `Unable to prepare ${originalFile.name}.`
//         );
//       }

//       if (!copyResult.localUri) {
//         throw new Error("Local file URI is missing.");
//       }

//       const fileName =
//         originalFile.name || `course_content_${Date.now()}_${i}`;

//       preparedFiles.push({
//         uri: copyResult.localUri,
//         name: fileName,
//         type:
//           originalFile.type ||
//           getMimeTypeFromFileName(fileName),
//         size: Number(originalFile.size || 0),
//       });
//     }

//     return preparedFiles;
//   };

//   // =====================================================
//   // PICK MULTIPLE COURSE CONTENT FILES
//   // =====================================================

//   const pickCourseContent = async () => {
//     try {
//       const results = await pick({
//         type: [
//           types.pdf,
//           types.doc,
//           types.docx,
//           types.images,
//         ],
//         allowMultiSelection: true,
//         allowVirtualFiles: false,
//       });

//       if (!results || results.length === 0) return;

//       const preparedFiles = await preparePickedFiles(results);

//       const combinedFiles = [...selectedFiles, ...preparedFiles];

//       const validationError = validateFiles(combinedFiles);

//       if (validationError) {
//         Alert.alert("Invalid Files", validationError);
//         return;
//       }

//       setSelectedFiles(combinedFiles);

//       Alert.alert(
//         "Files Selected",
//         `${preparedFiles.length} file(s) added successfully.`
//       );
//     } catch (error) {
//       if (
//         isErrorWithCode(error) &&
//         error.code === errorCodes.OPERATION_CANCELED
//       ) {
//         return;
//       }

//       console.log("FILE PICKER ERROR:", error);

//       Alert.alert(
//         "File Error",
//         error?.message || "Unable to select files."
//       );
//     }
//   };

//   // =====================================================
//   // REMOVE SELECTED UPLOAD FILE
//   // =====================================================

//   const removeSelectedFile = (index) => {
//     setSelectedFiles((previous) =>
//       previous.filter((_, i) => i !== index)
//     );
//   };

//   // =====================================================
//   // UPLOAD COURSE CONTENT
//   //
//   // POST /Student/upload-course-content
//   //
//   // Backend DTO:
//   // course_id
//   // description
//   // files (multiple)
//   //
//   // IMPORTANT:
//   // Backend automatically generates title from filename.
//   // =====================================================

//   const uploadCourseContent = async () => {
//     if (!selectedCourse?.course_id) {
//       Alert.alert("Error", "Course information is missing.");
//       return;
//     }

//     if (selectedFiles.length === 0) {
//       Alert.alert(
//         "Required",
//         "Please select at least one Course Content file."
//       );

//       return;
//     }

//     const validationError = validateFiles(selectedFiles);

//     if (validationError) {
//       Alert.alert("Invalid Files", validationError);
//       return;
//     }

//     try {
//       const token = await getToken();

//       if (!token) return;

//       setUploadingContent(true);

//       const uploadUrl = `${BASE_URL}/Student/upload-course-content`;

//       const formData = [
//         {
//           name: "course_id",
//           data: String(selectedCourse.course_id),
//         },
//         {
//           name: "description",
//           data: contentDescription.trim(),
//         },
//       ];

//       // Send all selected files using the SAME field name: files
//       selectedFiles.forEach((file) => {
//         const filePath = file.uri.startsWith("file://")
//           ? file.uri.replace("file://", "")
//           : file.uri;

//         formData.push({
//           name: "files",
//           filename: file.name,
//           type:
//             file.type ||
//             getMimeTypeFromFileName(file.name),
//           data: ReactNativeBlobUtil.wrap(filePath),
//         });
//       });

//       console.log("UPLOADING COURSE:", selectedCourse.course_id);
//       console.log("TOTAL FILES:", selectedFiles.length);

//       const response = await ReactNativeBlobUtil.fetch(
//         "POST",
//         uploadUrl,
//         {
//           Authorization: `Bearer ${token}`,
//           Accept: "application/json",
//           "Content-Type": "multipart/form-data",
//         },
//         formData
//       );

//       const status = response.info().status;

//       let data = {};

//       try {
//         data = response.data
//           ? JSON.parse(response.data)
//           : {};
//       } catch (error) {
//         console.log("UPLOAD JSON PARSE ERROR:", error);
//       }

//       console.log("UPLOAD STATUS:", status);
//       console.log("UPLOAD RESPONSE:", data);

//       if (status >= 200 && status < 300) {
//         const uploadedCount =
//           data?.totalUploaded || selectedFiles.length;

//         Alert.alert(
//           "Success",
//           `${data?.message || "Course content uploaded successfully."}\n\nFiles uploaded: ${uploadedCount}`,
//           [
//             {
//               text: "OK",
//               onPress: async () => {
//                 setShowContentModal(false);
//                 setSelectedCourse(null);
//                 setContentDescription("");
//                 setSelectedFiles([]);

//                 await fetchMyCourses();
//               },
//             },
//           ]
//         );
//       } else {
//         Alert.alert(
//           "Upload Failed",
//           data?.message ||
//             data?.title ||
//             data?.error ||
//             response.data ||
//             `Upload failed. HTTP ${status}`
//         );
//       }
//     } catch (error) {
//       console.log("BLOB UPLOAD ERROR:", error);

//       Alert.alert(
//         "Upload Error",
//         error?.message || "Unable to upload course content."
//       );
//     } finally {
//       setUploadingContent(false);
//     }
//   };

//   // =====================================================
//   // CLOSE UPLOAD MODAL
//   // =====================================================

//   const closeContentModal = () => {
//     if (uploadingContent) return;

//     Alert.alert(
//       "Course Content Required",
//       "Course Content is required for this course. Are you sure you want to close?",
//       [
//         {
//           text: "Continue Uploading",
//           style: "cancel",
//         },
//         {
//           text: "Close",
//           style: "destructive",
//           onPress: () => {
//             setShowContentModal(false);
//             setSelectedCourse(null);
//             setContentDescription("");
//             setSelectedFiles([]);
//           },
//         },
//       ]
//     );
//   };

//   // =====================================================
//   // UPDATE: OPEN EDIT MODAL
//   // =====================================================

//   const openEditContent = (item) => {
//     setEditingContent(item);

//     setEditTitle(item?.title || "");
//     setEditDescription(item?.description || "");
//     setEditFile(null);

//     setShowEditModal(true);
//   };

//   // =====================================================
//   // PICK REPLACEMENT FILE
//   // =====================================================

//   const pickReplacementFile = async () => {
//     try {
//       const results = await pick({
//         type: [
//           types.pdf,
//           types.doc,
//           types.docx,
//           types.images,
//         ],
//         allowMultiSelection: false,
//         allowVirtualFiles: false,
//       });

//       if (!results || results.length === 0) return;

//       const preparedFiles = await preparePickedFiles(results);

//       const file = preparedFiles[0];

//       const validationError = validateFiles([file]);

//       if (validationError) {
//         Alert.alert("Invalid File", validationError);
//         return;
//       }

//       setEditFile(file);
//     } catch (error) {
//       if (
//         isErrorWithCode(error) &&
//         error.code === errorCodes.OPERATION_CANCELED
//       ) {
//         return;
//       }

//       console.log("REPLACEMENT FILE PICKER ERROR:", error);

//       Alert.alert(
//         "File Error",
//         error?.message || "Unable to select replacement file."
//       );
//     }
//   };

//   // =====================================================
//   // UPDATE COURSE CONTENT
//   //
//   // PUT /Student/update-course-content/{contentId}
//   //
//   // Backend DTO:
//   // title (optional)
//   // description (optional)
//   // file (optional - singular)
//   // =====================================================

//   const updateCourseContent = async () => {
//     if (!editingContent?.content_id) {
//       Alert.alert("Error", "Content information is missing.");
//       return;
//     }

//     if (!editTitle.trim()) {
//       Alert.alert("Required", "Title cannot be empty.");
//       return;
//     }

//     if (editFile) {
//       const validationError = validateFiles([editFile]);

//       if (validationError) {
//         Alert.alert("Invalid File", validationError);
//         return;
//       }
//     }

//     try {
//       const token = await getToken();

//       if (!token) return;

//       setUpdatingContent(true);

//       const url = `${BASE_URL}/Student/update-course-content/${editingContent.content_id}`;

//       const formData = [
//         {
//           name: "title",
//           data: editTitle.trim(),
//         },
//         {
//           name: "description",
//           data: editDescription.trim(),
//         },
//       ];

//       // Update API uses "file" singular, not "files".
//       if (editFile) {
//         const filePath = editFile.uri.startsWith("file://")
//           ? editFile.uri.replace("file://", "")
//           : editFile.uri;

//         formData.push({
//           name: "file",
//           filename: editFile.name,
//           type:
//             editFile.type ||
//             getMimeTypeFromFileName(editFile.name),
//           data: ReactNativeBlobUtil.wrap(filePath),
//         });
//       }

//       const response = await ReactNativeBlobUtil.fetch(
//         "PUT",
//         url,
//         {
//           Authorization: `Bearer ${token}`,
//           Accept: "application/json",
//           "Content-Type": "multipart/form-data",
//         },
//         formData
//       );

//       const status = response.info().status;

//       let data = {};

//       try {
//         data = response.data
//           ? JSON.parse(response.data)
//           : {};
//       } catch (error) {
//         console.log("UPDATE JSON PARSE ERROR:", error);
//       }

//       console.log("UPDATE CONTENT STATUS:", status);
//       console.log("UPDATE CONTENT RESPONSE:", data);

//       if (status >= 200 && status < 300) {
//         Alert.alert(
//           "Success",
//           data?.message || "Course content updated successfully.",
//           [
//             {
//               text: "OK",
//               onPress: async () => {
//                 setShowEditModal(false);
//                 setEditingContent(null);
//                 setEditTitle("");
//                 setEditDescription("");
//                 setEditFile(null);

//                 if (selectedContentCourse) {
//                   await fetchCourseContent(selectedContentCourse);
//                 }
//               },
//             },
//           ]
//         );
//       } else {
//         Alert.alert(
//           "Update Failed",
//           data?.message ||
//             data?.title ||
//             response.data ||
//             `Update failed. HTTP ${status}`
//         );
//       }
//     } catch (error) {
//       console.log("UPDATE COURSE CONTENT ERROR:", error);

//       Alert.alert(
//         "Update Error",
//         error?.message || "Unable to update course content."
//       );
//     } finally {
//       setUpdatingContent(false);
//     }
//   };

//   // =====================================================
//   // CLOSE EDIT MODAL
//   // =====================================================

//   const closeEditModal = () => {
//     if (updatingContent) return;

//     setShowEditModal(false);
//     setEditingContent(null);
//     setEditTitle("");
//     setEditDescription("");
//     setEditFile(null);
//   };

//   // =====================================================
//   // DELETE COURSE CONTENT
//   //
//   // DELETE /Student/delete-course-content/{contentId}
//   // =====================================================

//   const deleteCourseContent = (item) => {
//     if (!item?.content_id) {
//       Alert.alert("Error", "Content information is missing.");
//       return;
//     }

//     Alert.alert(
//       "Delete Course Content",
//       `Are you sure you want to delete "${item.title || item.file_name}"?`,
//       [
//         {
//           text: "Cancel",
//           style: "cancel",
//         },
//         {
//           text: "Delete",
//           style: "destructive",
//           onPress: async () => {
//             try {
//               setDeletingContentId(item.content_id);

//               const token = await getToken();

//               if (!token) return;

//               const url = `${BASE_URL}/Student/delete-course-content/${item.content_id}`;

//               const res = await apiFetch(url, {
//                 method: "DELETE",
//                 headers: {
//                   Authorization: `Bearer ${token}`,
//                   Accept: "application/json",
//                 },
//               });

//               const data = await readJsonResponse(res);

//               console.log("DELETE CONTENT RESPONSE:", data);

//               if (res.ok) {
//                 setCourseContent((previous) =>
//                   previous.filter(
//                     (content) =>
//                       content.content_id !== item.content_id
//                   )
//                 );

//                 Alert.alert(
//                   "Success",
//                   data?.message || "Course content deleted successfully."
//                 );
//               } else {
//                 Alert.alert(
//                   "Delete Failed",
//                   data?.message || "Unable to delete course content."
//                 );
//               }
//             } catch (error) {
//               console.log("DELETE COURSE CONTENT ERROR:", error);

//               Alert.alert(
//                 "Delete Error",
//                 "Unable to connect to server."
//               );
//             } finally {
//               setDeletingContentId(null);
//             }
//           },
//         },
//       ]
//     );
//   };

//   // =====================================================
//   // FILE NAME
//   // =====================================================

//   const getFileName = () => {
//     if (!selectedFiles.length) return "No files selected";

//     return `${selectedFiles.length} file(s) selected`;
//   };

//   // =====================================================
//   // FORMAT DATE
//   // =====================================================

//   const formatDate = (dateValue) => {
//     if (!dateValue) return "Date not available";

//     try {
//       const date = new Date(dateValue);

//       if (Number.isNaN(date.getTime())) {
//         return String(dateValue);
//       }

//       return date.toLocaleDateString("en-GB", {
//         day: "2-digit",
//         month: "short",
//         year: "numeric",
//       });
//     } catch {
//       return String(dateValue);
//     }
//   };

//   // =====================================================
//   // FILE ICON
//   // =====================================================

//   const getFileIcon = (fileName) => {
//     const name = String(fileName || "").toLowerCase();

//     if (name.endsWith(".pdf")) return "picture-as-pdf";

//     if (
//       name.endsWith(".jpg") ||
//       name.endsWith(".jpeg") ||
//       name.endsWith(".png")
//     ) {
//       return "image";
//     }

//     if (name.endsWith(".doc") || name.endsWith(".docx")) {
//       return "description";
//     }

//     return "insert-drive-file";
//   };

//   // =====================================================
//   // RENDER COURSE CODES
//   // =====================================================

//   const renderCourseCodes = (course) => {
//     const codes = getCourseCodes(course);

//     if (codes.length === 0) {
//       return (
//         <Text style={styles.noCodesText}>
//           No course code available
//         </Text>
//       );
//     }

//     return (
//       <View style={styles.codesContainer}>
//         {codes.map((code, index) => (
//           <View
//             key={code.course_code_id || index}
//             style={styles.codeBox}
//           >
//             <View style={styles.codeHeader}>
//               <Icon
//                 name="confirmation-number"
//                 size={14}
//                 color={PRIMARY}
//               />

//               <Text style={styles.courseCodeText}>
//                 {code.course_code || "Code not available"}
//               </Text>
//             </View>

//             {code.institute ? (
//               <Text style={styles.codeDetail}>
//                 Institute: {code.institute}
//               </Text>
//             ) : null}

//             {code.program ? (
//               <Text style={styles.codeDetail}>
//                 Program: {code.program}
//               </Text>
//             ) : null}

//             {code.description ? (
//               <Text style={styles.codeDescription}>
//                 {code.description}
//               </Text>
//             ) : null}
//           </View>
//         ))}
//       </View>
//     );
//   };

//   // =====================================================
//   // UI
//   // =====================================================

//   return (
//     <SafeAreaView style={styles.container}>
//       <StatusBar
//         backgroundColor="#FFFFFF"
//         barStyle="dark-content"
//       />

//       {/* HEADER */}

//       <View style={styles.header}>
//         <TouchableOpacity
//           style={styles.iconButton}
//           activeOpacity={0.7}
//           onPress={() => navigation.navigate("StudentDrawer")}
//         >
//           <Icon name="menu" size={24} color="#1E293B" />
//         </TouchableOpacity>

//         <View style={styles.headerCenter}>
//           <Image
//             source={require("../../../assets/images/logo.png")}
//             style={styles.logoImage}
//           />

//           <Text style={styles.logoText}>House of Tutor</Text>
//         </View>

//         <View style={{ width: 40 }} />
//       </View>

//       {/* =====================================================
//           COURSE PLAN MODAL
//       ===================================================== */}

//       <Modal
//         visible={!!planCourse}
//         transparent
//         animationType="fade"
//         onRequestClose={() => {
//           if (!addingId) setPlanCourse(null);
//         }}
//       >
//         <View style={styles.planOverlay}>
//           <View style={styles.planContainer}>
//             <Text style={styles.planHeading}>
//               Choose your course plan
//             </Text>

//             <Text style={styles.planSubtitle}>
//               {planCourse?.course_name} · 16 classes total
//             </Text>

//             {coursePlans.map((plan) => (
//               <TouchableOpacity
//                 key={plan.key}
//                 disabled={!!addingId}
//                 onPress={() => setChosenPlan(plan.key)}
//                 accessibilityRole="radio"
//                 accessibilityState={{
//                   checked: chosenPlan === plan.key,
//                 }}
//                 style={[
//                   styles.planOption,
//                   chosenPlan === plan.key && styles.selectedPlanOption,
//                 ]}
//               >
//                 <Text style={styles.planOptionTitle}>
//                   {plan.title}
//                 </Text>

//                 <Text style={styles.planOptionDescription}>
//                   {plan.description}
//                 </Text>
//               </TouchableOpacity>
//             ))}

//             <Text style={styles.planNote}>
//               Your tutor and you must have enough matching weekly
//               availability.
//             </Text>

//             <TouchableOpacity
//               disabled={!chosenPlan || !!addingId}
//               onPress={() => addCourse(planCourse, chosenPlan)}
//               style={[
//                 styles.enrollButton,
//                 (!chosenPlan || addingId) && styles.disabledButton,
//               ]}
//             >
//               {addingId ? (
//                 <ActivityIndicator color="#FFFFFF" />
//               ) : (
//                 <Text style={styles.enrollButtonText}>
//                   Enroll
//                 </Text>
//               )}
//             </TouchableOpacity>

//             <TouchableOpacity
//               disabled={!!addingId}
//               onPress={() => setPlanCourse(null)}
//               style={styles.planCancel}
//             >
//               <Text style={styles.planCancelText}>Cancel</Text>
//             </TouchableOpacity>
//           </View>
//         </View>
//       </Modal>

//       {/* =====================================================
//           MAIN CONTENT
//       ===================================================== */}

//       <View style={styles.content}>
//         {!showCourses ? (
//           <>
//             <View style={styles.sectionHeader}>
//               <View>
//                 <Text style={styles.pageTitle}>My Courses</Text>

//                 <Text style={styles.pageSubtitle}>
//                   {myCourses.length}{" "}
//                   {myCourses.length === 1 ? "course" : "courses"} currently
//                   enrolled
//                 </Text>
//               </View>
//             </View>

//             {loading ? (
//               <View style={styles.loadingState}>
//                 <ActivityIndicator size="large" color={PRIMARY} />

//                 <Text style={styles.loadingText}>
//                   Loading your courses...
//                 </Text>
//               </View>
//             ) : (
//               <ScrollView
//                 showsVerticalScrollIndicator={false}
//                 contentContainerStyle={styles.scrollContent}
//               >
//                 {myCourses.length > 0 ? (
//                   myCourses.map((course, index) => (
//                     <TouchableOpacity
//                       key={course.course_id || index}
//                       style={styles.courseCard}
//                       activeOpacity={0.75}
//                       onPress={() => fetchCourseContent(course)}
//                     >
//                       <View style={styles.courseIconBox}>
//                         <Icon
//                           name="class"
//                           size={22}
//                           color={PRIMARY}
//                         />
//                       </View>

//                       <View style={styles.courseInfo}>
//                         <Text style={styles.courseTitle}>
//                           {course.course_name}
//                         </Text>

//                         <View style={styles.activeTag}>
//                           <View style={styles.activeDot} />

//                           <Text style={styles.activeTagText}>
//                             Enrolled
//                           </Text>
//                         </View>

//                         <Text style={styles.tapContentText}>
//                           {course.selected_plan_type === "Accelerated"
//                             ? "Fast track"
//                             : "Normal"}
//                           : {course.selected_duration_weeks} weeks ·{" "}
//                           {course.selected_classes_per_week} class(es)/week
//                         </Text>

//                         <Text style={styles.tapContentText}>
//                           Tap to view course content
//                         </Text>
//                       </View>

//                       <Icon
//                         name="chevron-right"
//                         size={24}
//                         color="#94A3B8"
//                       />
//                     </TouchableOpacity>
//                   ))
//                 ) : (
//                   <View style={styles.emptyCard}>
//                     <View style={styles.emptyIconCircle}>
//                       <Icon
//                         name="menu-book"
//                         size={36}
//                         color="#94A3B8"
//                       />
//                     </View>

//                     <Text style={styles.emptyTitle}>
//                       No Courses Added Yet
//                     </Text>

//                     <Text style={styles.emptySubtitle}>
//                       Tap the button below to browse available courses
//                       and start learning.
//                     </Text>
//                   </View>
//                 )}
//               </ScrollView>
//             )}

//             <TouchableOpacity
//               style={styles.floatingBtn}
//               activeOpacity={0.85}
//               onPress={openCourseCatalog}
//             >
//               <Icon name="add" size={28} color="#FFFFFF" />

//               <Text style={styles.floatingBtnText}>
//                 Add Course
//               </Text>
//             </TouchableOpacity>
//           </>
//         ) : (
//           /* COURSE CATALOG */

//           <View style={styles.catalogContainer}>
//             <View style={styles.catalogHeader}>
//               <View>
//                 <Text style={styles.pageTitle}>Course Catalog</Text>

//                 <Text style={styles.pageSubtitle}>
//                   Search by course name or course code
//                 </Text>
//               </View>

//               <TouchableOpacity
//                 style={styles.closeButton}
//                 activeOpacity={0.7}
//                 onPress={() => {
//                   setShowCourses(false);
//                   setSearchQuery("");
//                   setAvailableCourses([]);
//                 }}
//               >
//                 <Icon name="close" size={20} color="#64748B" />
//               </TouchableOpacity>
//             </View>

//             {/* SEARCH INPUT */}

//             <View style={styles.searchBox}>
//               <Icon
//                 name="search"
//                 size={20}
//                 color="#94A3B8"
//                 style={styles.searchIcon}
//               />

//               <TextInput
//                 style={styles.searchInput}
//                 placeholder="Search course name or code (e.g. OOP, CS201)"
//                 placeholderTextColor="#94A3B8"
//                 value={searchQuery}
//                 onChangeText={setSearchQuery}
//                 autoCorrect={false}
//                 returnKeyType="search"
//               />

//               {searchQuery.length > 0 && (
//                 <TouchableOpacity onPress={() => setSearchQuery("")}>
//                   <Icon
//                     name="cancel"
//                     size={18}
//                     color="#94A3B8"
//                   />
//                 </TouchableOpacity>
//               )}
//             </View>

//             <Text style={styles.searchHint}>
//               Search supports partial course names and course codes.
//             </Text>

//             {loading ? (
//               <View style={styles.loadingState}>
//                 <ActivityIndicator size="large" color={PRIMARY} />

//                 <Text style={styles.loadingText}>
//                   Searching courses...
//                 </Text>
//               </View>
//             ) : (
//               <ScrollView
//                 showsVerticalScrollIndicator={false}
//                 contentContainerStyle={styles.scrollContent}
//                 keyboardShouldPersistTaps="handled"
//               >
//                 {availableCourses.length > 0 ? (
//                   <>
//                     <Text style={styles.resultCount}>
//                       {availableCourses.length}{" "}
//                       {availableCourses.length === 1
//                         ? "course found"
//                         : "courses found"}
//                     </Text>

//                     {availableCourses.map((course, index) => (
//                       <View
//                         key={course.course_id || index}
//                         style={styles.availableCard}
//                       >
//                         <View style={styles.availableCardTop}>
//                           <View style={styles.availableIconBox}>
//                             <Icon
//                               name="school"
//                               size={22}
//                               color="#0EA5E9"
//                             />
//                           </View>

//                           <View style={styles.courseInfo}>
//                             <Text style={styles.courseTitle}>
//                               {course.course_name}
//                             </Text>

//                             <Text style={styles.availableSubtext}>
//                               Course Content required after adding
//                             </Text>
//                           </View>

//                           <TouchableOpacity
//                             style={styles.addBtn}
//                             activeOpacity={0.8}
//                             disabled={addingId === course.course_id}
//                             onPress={() => {
//                               setChosenPlan(null);
//                               setPlanCourse(course);
//                             }}
//                           >
//                             {addingId === course.course_id ? (
//                               <ActivityIndicator
//                                 size="small"
//                                 color="#FFFFFF"
//                               />
//                             ) : (
//                               <>
//                                 <Icon
//                                   name="add"
//                                   size={16}
//                                   color="#FFFFFF"
//                                 />

//                                 <Text style={styles.addBtnText}>
//                                   Add
//                                 </Text>
//                               </>
//                             )}
//                           </TouchableOpacity>
//                         </View>

//                         {renderCourseCodes(course)}
//                       </View>
//                     ))}
//                   </>
//                 ) : (
//                   <View style={styles.emptyCard}>
//                     <View style={styles.emptyIconCircle}>
//                       <Icon
//                         name="search-off"
//                         size={36}
//                         color="#94A3B8"
//                       />
//                     </View>

//                     <Text style={styles.emptyTitle}>
//                       No Courses Found
//                     </Text>

//                     <Text style={styles.emptySubtitle}>
//                       {searchQuery.trim()
//                         ? `No courses found for "${searchQuery}". Try another course name or code.`
//                         : "There are no additional courses available at this time."}
//                     </Text>
//                   </View>
//                 )}
//               </ScrollView>
//             )}
//           </View>
//         )}
//       </View>

//       {/* =====================================================
//           UPLOAD COURSE CONTENT MODAL
//       ===================================================== */}

//       <Modal
//         visible={showContentModal}
//         animationType="slide"
//         transparent
//         onRequestClose={closeContentModal}
//       >
//         <View style={styles.modalOverlay}>
//           <View style={styles.modalContainer}>
//             <View style={styles.modalHeader}>
//               <View style={styles.modalTitleArea}>
//                 <Text style={styles.modalTitle}>
//                   Course Content
//                 </Text>

//                 <Text style={styles.modalSubtitle}>
//                   Upload async lesson plan
//                 </Text>
//               </View>

//               <TouchableOpacity
//                 style={styles.modalCloseButton}
//                 disabled={uploadingContent}
//                 onPress={closeContentModal}
//               >
//                 <Icon name="close" size={22} color="#64748B" />
//               </TouchableOpacity>
//             </View>

//             <ScrollView
//               showsVerticalScrollIndicator={false}
//               contentContainerStyle={styles.modalScrollContent}
//               keyboardShouldPersistTaps="handled"
//             >
//               <View style={styles.selectedCourseBox}>
//                 <View style={styles.selectedCourseIcon}>
//                   <Icon name="school" size={22} color={PRIMARY} />
//                 </View>

//                 <View style={styles.selectedCourseInfo}>
//                   <Text style={styles.selectedCourseLabel}>
//                     Selected Course
//                   </Text>

//                   <Text style={styles.selectedCourseName}>
//                     {selectedCourse?.course_name}
//                   </Text>
//                 </View>
//               </View>

//               <View style={styles.requiredMessage}>
//                 <Icon
//                   name="info-outline"
//                   size={20}
//                   color="#0284C7"
//                 />

//                 <Text style={styles.requiredMessageText}>
//                   Upload one or multiple course content files. The title
//                   of each file will automatically be generated from its
//                   filename.
//                 </Text>
//               </View>

//               <Text style={styles.inputLabel}>
//                 Description
//               </Text>

//               <TextInput
//                 style={[
//                   styles.textInput,
//                   styles.descriptionInput,
//                 ]}
//                 placeholder="Enter a description for these files..."
//                 placeholderTextColor="#94A3B8"
//                 value={contentDescription}
//                 onChangeText={setContentDescription}
//                 multiline
//                 numberOfLines={4}
//                 textAlignVertical="top"
//               />

//               <Text style={styles.inputLabel}>
//                 Course Content Files *
//               </Text>

//               <TouchableOpacity
//                 style={styles.filePickerButton}
//                 activeOpacity={0.8}
//                 onPress={pickCourseContent}
//                 disabled={uploadingContent}
//               >
//                 <View style={styles.fileIconBox}>
//                   <Icon
//                     name="cloud-upload"
//                     size={24}
//                     color={PRIMARY}
//                   />
//                 </View>

//                 <View style={styles.filePickerInfo}>
//                   <Text style={styles.filePickerTitle}>
//                     Select Course Content
//                   </Text>

//                   <Text
//                     style={styles.filePickerSubtitle}
//                     numberOfLines={2}
//                   >
//                     {getFileName()}
//                   </Text>
//                 </View>

//                 <Icon
//                   name="attach-file"
//                   size={22}
//                   color="#64748B"
//                 />
//               </TouchableOpacity>

//               {/* SELECTED FILES */}

//               {selectedFiles.length > 0 && (
//                 <View style={styles.selectedFilesContainer}>
//                   <Text style={styles.selectedFilesHeading}>
//                     Selected Files ({selectedFiles.length})
//                   </Text>

//                   {selectedFiles.map((file, index) => (
//                     <View
//                       key={`${file.name}_${index}`}
//                       style={styles.selectedFileRow}
//                     >
//                       <Icon
//                         name={getFileIcon(file.name)}
//                         size={21}
//                         color={PRIMARY}
//                       />

//                       <Text
//                         style={styles.selectedFileName}
//                         numberOfLines={2}
//                       >
//                         {file.name}
//                       </Text>

//                       <TouchableOpacity
//                         disabled={uploadingContent}
//                         onPress={() => removeSelectedFile(index)}
//                       >
//                         <Icon
//                           name="close"
//                           size={21}
//                           color="#DC2626"
//                         />
//                       </TouchableOpacity>
//                     </View>
//                   ))}
//                 </View>
//               )}

//               <Text style={styles.allowedFilesText}>
//                 Allowed: PDF, DOC, DOCX, JPG, JPEG, PNG. Maximum total
//                 upload size: 100 MB.
//               </Text>

//               <TouchableOpacity
//                 style={[
//                   styles.uploadButton,
//                   uploadingContent && styles.disabledButton,
//                 ]}
//                 activeOpacity={0.85}
//                 disabled={uploadingContent}
//                 onPress={uploadCourseContent}
//               >
//                 {uploadingContent ? (
//                   <>
//                     <ActivityIndicator
//                       size="small"
//                       color="#FFFFFF"
//                     />

//                     <Text style={styles.uploadButtonText}>
//                       Uploading...
//                     </Text>
//                   </>
//                 ) : (
//                   <>
//                     <Icon
//                       name="cloud-upload"
//                       size={20}
//                       color="#FFFFFF"
//                     />

//                     <Text style={styles.uploadButtonText}>
//                       Upload Course Content
//                     </Text>
//                   </>
//                 )}
//               </TouchableOpacity>

//               <TouchableOpacity
//                 style={styles.cancelButton}
//                 disabled={uploadingContent}
//                 onPress={closeContentModal}
//               >
//                 <Text style={styles.cancelButtonText}>
//                   Cancel
//                 </Text>
//               </TouchableOpacity>
//             </ScrollView>
//           </View>
//         </View>
//       </Modal>

//       {/* =====================================================
//           VIEW COURSE CONTENT MODAL
//       ===================================================== */}

//       <Modal
//         visible={showCourseContentModal}
//         animationType="slide"
//         transparent
//         onRequestClose={closeCourseContentModal}
//       >
//         <View style={styles.modalOverlay}>
//           <View style={styles.contentModalContainer}>
//             <View style={styles.modalHeader}>
//               <View style={styles.modalTitleArea}>
//                 <Text style={styles.modalTitle}>
//                   Course Content
//                 </Text>

//                 <Text style={styles.modalSubtitle}>
//                   {selectedContentCourse?.course_name}
//                 </Text>
//               </View>

//               <TouchableOpacity
//                 style={styles.modalCloseButton}
//                 onPress={closeCourseContentModal}
//                 disabled={
//                   loadingCourseContent ||
//                   !!deletingContentId ||
//                   updatingContent
//                 }
//               >
//                 <Icon name="close" size={22} color="#64748B" />
//               </TouchableOpacity>
//             </View>

//             {loadingCourseContent ? (
//               <View style={styles.contentLoading}>
//                 <ActivityIndicator
//                   size="large"
//                   color={PRIMARY}
//                 />

//                 <Text style={styles.loadingText}>
//                   Loading course content...
//                 </Text>
//               </View>
//             ) : (
//               <ScrollView
//                 showsVerticalScrollIndicator={false}
//                 contentContainerStyle={styles.contentList}
//               >
//                 {courseContent.length > 0 ? (
//                   <>
//                     <View style={styles.contentCountBox}>
//                       <Icon
//                         name="library-books"
//                         size={20}
//                         color={PRIMARY}
//                       />

//                       <Text style={styles.contentCountText}>
//                         {courseContent.length}{" "}
//                         {courseContent.length === 1
//                           ? "content"
//                           : "contents"}{" "}
//                         uploaded
//                       </Text>
//                     </View>

//                     {courseContent.map((item, index) => (
//                       <View
//                         key={item.content_id || index}
//                         style={styles.contentCard}
//                       >
//                         <View style={styles.contentCardTop}>
//                           <View style={styles.contentFileIcon}>
//                             <Icon
//                               name={getFileIcon(item.file_name)}
//                               size={26}
//                               color={PRIMARY}
//                             />
//                           </View>

//                           <View style={styles.contentInfo}>
//                             <Text style={styles.contentTitle}>
//                               {item.title || "Untitled"}
//                             </Text>

//                             {item.description ? (
//                               <Text style={styles.contentDescription}>
//                                 {item.description}
//                               </Text>
//                             ) : null}

//                             <View style={styles.fileNameRow}>
//                               <Icon
//                                 name="attach-file"
//                                 size={14}
//                                 color="#64748B"
//                               />

//                               <Text
//                                 style={styles.contentFileName}
//                                 numberOfLines={2}
//                               >
//                                 {item.file_name || "Course content file"}
//                               </Text>
//                             </View>

//                             <View style={styles.dateRow}>
//                               <Icon
//                                 name="calendar-today"
//                                 size={13}
//                                 color="#94A3B8"
//                               />

//                               <Text style={styles.contentDate}>
//                                 Uploaded: {formatDate(item.uploaded_date)}
//                               </Text>
//                             </View>
//                           </View>
//                         </View>

//                         {/* OPEN FILE */}

//                         <TouchableOpacity
//                           style={styles.openFileButton}
//                           activeOpacity={0.8}
//                           onPress={() => openCourseContentFile(item)}
//                         >
//                           <Icon
//                             name="open-in-new"
//                             size={18}
//                             color="#FFFFFF"
//                           />

//                           <Text style={styles.openFileText}>
//                             Open File
//                           </Text>
//                         </TouchableOpacity>

//                         {/* EDIT AND DELETE */}

//                         <View style={styles.contentActions}>
//                           <TouchableOpacity
//                             style={styles.editContentButton}
//                             disabled={
//                               !!deletingContentId ||
//                               updatingContent
//                             }
//                             onPress={() => openEditContent(item)}
//                           >
//                             <Icon
//                               name="edit"
//                               size={17}
//                               color="#FFFFFF"
//                             />

//                             <Text style={styles.actionButtonText}>
//                               Edit
//                             </Text>
//                           </TouchableOpacity>

//                           <TouchableOpacity
//                             style={styles.deleteContentButton}
//                             disabled={
//                               !!deletingContentId ||
//                               updatingContent
//                             }
//                             onPress={() => deleteCourseContent(item)}
//                           >
//                             {deletingContentId === item.content_id ? (
//                               <ActivityIndicator
//                                 size="small"
//                                 color="#FFFFFF"
//                               />
//                             ) : (
//                               <>
//                                 <Icon
//                                   name="delete"
//                                   size={17}
//                                   color="#FFFFFF"
//                                 />

//                                 <Text style={styles.actionButtonText}>
//                                   Delete
//                                 </Text>
//                               </>
//                             )}
//                           </TouchableOpacity>
//                         </View>
//                       </View>
//                     ))}
//                   </>
//                 ) : (
//                   <View style={styles.noContentBox}>
//                     <View style={styles.noContentIcon}>
//                       <Icon
//                         name="folder-open"
//                         size={40}
//                         color="#94A3B8"
//                       />
//                     </View>

//                     <Text style={styles.noContentTitle}>
//                       No Course Content
//                     </Text>

//                     <Text style={styles.noContentText}>
//                       No course content or async lesson plan has been
//                       uploaded for this course yet.
//                     </Text>
//                   </View>
//                 )}
//               </ScrollView>
//             )}

//             <TouchableOpacity
//               style={styles.contentCloseButton}
//               onPress={closeCourseContentModal}
//               disabled={
//                 loadingCourseContent ||
//                 !!deletingContentId ||
//                 updatingContent
//               }
//             >
//               <Text style={styles.contentCloseButtonText}>
//                 Close
//               </Text>
//             </TouchableOpacity>
//           </View>
//         </View>
//       </Modal>

//       {/* =====================================================
//           EDIT COURSE CONTENT MODAL
//       ===================================================== */}

//       <Modal
//         visible={showEditModal}
//         animationType="slide"
//         transparent
//         onRequestClose={closeEditModal}
//       >
//         <View style={styles.modalOverlay}>
//           <View style={styles.modalContainer}>
//             <View style={styles.modalHeader}>
//               <View style={styles.modalTitleArea}>
//                 <Text style={styles.modalTitle}>
//                   Edit Course Content
//                 </Text>

//                 <Text style={styles.modalSubtitle}>
//                   Update title, description or replace file
//                 </Text>
//               </View>

//               <TouchableOpacity
//                 style={styles.modalCloseButton}
//                 disabled={updatingContent}
//                 onPress={closeEditModal}
//               >
//                 <Icon name="close" size={22} color="#64748B" />
//               </TouchableOpacity>
//             </View>

//             <ScrollView
//               showsVerticalScrollIndicator={false}
//               contentContainerStyle={styles.modalScrollContent}
//               keyboardShouldPersistTaps="handled"
//             >
//               <Text style={styles.inputLabel}>
//                 Content Title *
//               </Text>

//               <TextInput
//                 style={styles.textInput}
//                 placeholder="Enter content title"
//                 placeholderTextColor="#94A3B8"
//                 value={editTitle}
//                 onChangeText={setEditTitle}
//               />

//               <Text style={styles.inputLabel}>
//                 Description
//               </Text>

//               <TextInput
//                 style={[
//                   styles.textInput,
//                   styles.descriptionInput,
//                 ]}
//                 placeholder="Enter description..."
//                 placeholderTextColor="#94A3B8"
//                 value={editDescription}
//                 onChangeText={setEditDescription}
//                 multiline
//                 numberOfLines={4}
//                 textAlignVertical="top"
//               />

//               <Text style={styles.inputLabel}>
//                 Current File
//               </Text>

//               <View style={styles.currentFileBox}>
//                 <Icon
//                   name={getFileIcon(editingContent?.file_name)}
//                   size={23}
//                   color={PRIMARY}
//                 />

//                 <Text
//                   style={styles.currentFileName}
//                   numberOfLines={2}
//                 >
//                   {editingContent?.file_name || "No file"}
//                 </Text>
//               </View>

//               <Text style={styles.inputLabel}>
//                 Replace File (Optional)
//               </Text>

//               <TouchableOpacity
//                 style={styles.filePickerButton}
//                 onPress={pickReplacementFile}
//                 disabled={updatingContent}
//               >
//                 <View style={styles.fileIconBox}>
//                   <Icon
//                     name="attach-file"
//                     size={24}
//                     color={PRIMARY}
//                   />
//                 </View>

//                 <View style={styles.filePickerInfo}>
//                   <Text style={styles.filePickerTitle}>
//                     {editFile ? "Replacement Selected" : "Select New File"}
//                   </Text>

//                   <Text
//                     style={styles.filePickerSubtitle}
//                     numberOfLines={2}
//                   >
//                     {editFile?.name || "Keep current file"}
//                   </Text>
//                 </View>

//                 <Icon
//                   name="chevron-right"
//                   size={22}
//                   color="#64748B"
//                 />
//               </TouchableOpacity>

//               {editFile ? (
//                 <TouchableOpacity
//                   style={styles.removeReplacementButton}
//                   onPress={() => setEditFile(null)}
//                   disabled={updatingContent}
//                 >
//                   <Icon
//                     name="close"
//                     size={16}
//                     color="#DC2626"
//                   />

//                   <Text style={styles.removeReplacementText}>
//                     Remove replacement selection
//                   </Text>
//                 </TouchableOpacity>
//               ) : null}

//               <Text style={styles.allowedFilesText}>
//                 Allowed: PDF, DOC, DOCX, JPG, JPEG, PNG. Maximum file
//                 size: 100 MB.
//               </Text>

//               <TouchableOpacity
//                 style={[
//                   styles.uploadButton,
//                   updatingContent && styles.disabledButton,
//                 ]}
//                 disabled={updatingContent}
//                 onPress={updateCourseContent}
//               >
//                 {updatingContent ? (
//                   <>
//                     <ActivityIndicator
//                       size="small"
//                       color="#FFFFFF"
//                     />

//                     <Text style={styles.uploadButtonText}>
//                       Updating...
//                     </Text>
//                   </>
//                 ) : (
//                   <>
//                     <Icon
//                       name="save"
//                       size={20}
//                       color="#FFFFFF"
//                     />

//                     <Text style={styles.uploadButtonText}>
//                       Save Changes
//                     </Text>
//                   </>
//                 )}
//               </TouchableOpacity>

//               <TouchableOpacity
//                 style={styles.cancelButton}
//                 onPress={closeEditModal}
//                 disabled={updatingContent}
//               >
//                 <Text style={styles.cancelButtonText}>
//                   Cancel
//                 </Text>
//               </TouchableOpacity>
//             </ScrollView>
//           </View>
//         </View>
//       </Modal>

//       {/* =====================================================
//           BOTTOM NAVIGATION
//       ===================================================== */}

//       <View style={styles.bottomNav}>
//         <TouchableOpacity
//           style={styles.navItem}
//           activeOpacity={0.7}
//           onPress={() => navigation.navigate("StudentHome")}
//         >
//           <Icon
//             name="calendar-today"
//             size={22}
//             color="#94A3B8"
//           />

//           <Text style={styles.navText}>Schedule</Text>
//         </TouchableOpacity>

//         <TouchableOpacity
//           style={styles.navItem}
//           activeOpacity={0.7}
//         >
//           <View style={styles.activeNavIndicator}>
//             <Icon
//               name="library-add"
//               size={22}
//               color={PRIMARY}
//             />

//             <Text style={styles.navTextActive}>
//               Add Courses
//             </Text>
//           </View>
//         </TouchableOpacity>

//         <TouchableOpacity
//           style={styles.navItem}
//           activeOpacity={0.7}
//           onPress={() => navigation.navigate("StudentCourses")}
//         >
//           <Icon
//             name="menu-book"
//             size={22}
//             color="#94A3B8"
//           />

//           <Text style={styles.navText}>Courses</Text>
//         </TouchableOpacity>

//         <TouchableOpacity
//           style={styles.navItem}
//           activeOpacity={0.7}
//           onPress={() => navigation.navigate("StudentAllClasses")}
//         >
//           <Icon
//             name="school"
//             size={22}
//             color="#94A3B8"
//           />

//           <Text style={styles.navText}>Classes</Text>
//         </TouchableOpacity>
//       </View>
//     </SafeAreaView>
//   );
// };

// export default StudentAddCourses;

// // =====================================================
// // STYLES
// // =====================================================

// const styles = StyleSheet.create({
//   container: {
//     flex: 1,
//     backgroundColor: "#F8FAFC",
//   },

//   header: {
//     height: 60,
//     backgroundColor: "#FFFFFF",
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//     paddingHorizontal: 16,
//     borderBottomWidth: 1,
//     borderBottomColor: "#F1F5F9",
//   },

//   iconButton: {
//     width: 40,
//     height: 40,
//     borderRadius: 10,
//     backgroundColor: "#F8FAFC",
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
//     resizeMode: "contain",
//     marginRight: 8,
//   },

//   logoText: {
//     fontSize: 16,
//     fontWeight: "700",
//     color: PRIMARY,
//     letterSpacing: -0.3,
//   },

//   content: {
//     flex: 1,
//     paddingHorizontal: 20,
//     paddingTop: 20,
//   },

//   sectionHeader: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//     alignItems: "center",
//     marginBottom: 16,
//   },

//   pageTitle: {
//     fontSize: 22,
//     fontWeight: "800",
//     color: "#0F172A",
//     letterSpacing: -0.5,
//   },

//   pageSubtitle: {
//     fontSize: 13,
//     color: "#64748B",
//     marginTop: 2,
//   },

//   scrollContent: {
//     paddingBottom: 120,
//   },

//   loadingState: {
//     flex: 1,
//     justifyContent: "center",
//     alignItems: "center",
//     marginTop: 60,
//   },

//   loadingText: {
//     marginTop: 12,
//     fontSize: 14,
//     color: "#64748B",
//     fontWeight: "500",
//   },

//   courseCard: {
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: "#FFFFFF",
//     borderRadius: 14,
//     padding: 16,
//     marginBottom: 12,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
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

//   courseIconBox: {
//     width: 44,
//     height: 44,
//     borderRadius: 12,
//     backgroundColor: "#EEF2FF",
//     justifyContent: "center",
//     alignItems: "center",
//     marginRight: 14,
//   },

//   courseInfo: {
//     flex: 1,
//   },

//   courseTitle: {
//     fontSize: 15,
//     fontWeight: "700",
//     color: "#1E293B",
//   },

//   activeTag: {
//     flexDirection: "row",
//     alignItems: "center",
//     marginTop: 4,
//   },

//   activeDot: {
//     width: 6,
//     height: 6,
//     borderRadius: 3,
//     backgroundColor: "#10B981",
//     marginRight: 6,
//   },

//   activeTagText: {
//     fontSize: 12,
//     fontWeight: "600",
//     color: "#10B981",
//   },

//   tapContentText: {
//     fontSize: 11,
//     color: "#64748B",
//     marginTop: 5,
//   },

//   catalogContainer: {
//     flex: 1,
//   },

//   catalogHeader: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//     alignItems: "flex-start",
//     marginBottom: 16,
//   },

//   closeButton: {
//     width: 36,
//     height: 36,
//     borderRadius: 18,
//     backgroundColor: "#E2E8F0",
//     justifyContent: "center",
//     alignItems: "center",
//   },

//   searchBox: {
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: "#FFFFFF",
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     borderRadius: 12,
//     paddingHorizontal: 12,
//     height: 48,
//     marginBottom: 5,
//   },

//   searchIcon: {
//     marginRight: 8,
//   },

//   searchInput: {
//     flex: 1,
//     fontSize: 14,
//     color: "#0F172A",
//   },

//   searchHint: {
//     color: "#94A3B8",
//     fontSize: 11,
//     marginBottom: 12,
//   },

//   resultCount: {
//     fontSize: 12,
//     fontWeight: "700",
//     color: "#64748B",
//     marginBottom: 10,
//   },

//   availableCard: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 14,
//     padding: 14,
//     marginBottom: 12,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//   },

//   availableCardTop: {
//     flexDirection: "row",
//     alignItems: "center",
//   },

//   availableIconBox: {
//     width: 42,
//     height: 42,
//     borderRadius: 12,
//     backgroundColor: "#F0F9FF",
//     justifyContent: "center",
//     alignItems: "center",
//     marginRight: 12,
//   },

//   availableSubtext: {
//     fontSize: 12,
//     color: "#64748B",
//     marginTop: 3,
//   },

//   addBtn: {
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: PRIMARY,
//     paddingHorizontal: 14,
//     paddingVertical: 8,
//     borderRadius: 8,
//     minWidth: 70,
//     justifyContent: "center",
//   },

//   addBtnText: {
//     color: "#FFFFFF",
//     fontSize: 13,
//     fontWeight: "700",
//     marginLeft: 2,
//   },

//   codesContainer: {
//     marginTop: 12,
//     borderTopWidth: 1,
//     borderTopColor: "#F1F5F9",
//     paddingTop: 10,
//   },

//   codeBox: {
//     backgroundColor: "#F8FAFC",
//     borderRadius: 9,
//     padding: 10,
//     marginBottom: 7,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//   },

//   codeHeader: {
//     flexDirection: "row",
//     alignItems: "center",
//   },

//   courseCodeText: {
//     fontSize: 13,
//     fontWeight: "800",
//     color: PRIMARY,
//     marginLeft: 6,
//   },

//   codeDetail: {
//     fontSize: 11,
//     color: "#64748B",
//     marginTop: 4,
//   },

//   codeDescription: {
//     fontSize: 11,
//     color: "#64748B",
//     marginTop: 5,
//     lineHeight: 16,
//   },

//   noCodesText: {
//     fontSize: 11,
//     color: "#94A3B8",
//     marginTop: 10,
//   },

//   emptyCard: {
//     alignItems: "center",
//     justifyContent: "center",
//     paddingVertical: 48,
//     paddingHorizontal: 24,
//     backgroundColor: "#FFFFFF",
//     borderRadius: 16,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     marginTop: 10,
//   },

//   emptyIconCircle: {
//     width: 64,
//     height: 64,
//     borderRadius: 32,
//     backgroundColor: "#F1F5F9",
//     justifyContent: "center",
//     alignItems: "center",
//     marginBottom: 14,
//   },

//   emptyTitle: {
//     fontSize: 16,
//     fontWeight: "700",
//     color: "#1E293B",
//   },

//   emptySubtitle: {
//     fontSize: 13,
//     color: "#64748B",
//     textAlign: "center",
//     marginTop: 6,
//     lineHeight: 18,
//   },

//   floatingBtn: {
//     position: "absolute",
//     right: 20,
//     bottom: 80,
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: PRIMARY,
//     paddingHorizontal: 20,
//     paddingVertical: 14,
//     borderRadius: 30,
//     ...Platform.select({
//       ios: {
//         shadowColor: PRIMARY,
//         shadowOffset: { width: 0, height: 6 },
//         shadowOpacity: 0.35,
//         shadowRadius: 10,
//       },
//       android: {
//         elevation: 8,
//       },
//     }),
//   },

//   floatingBtnText: {
//     color: "#FFFFFF",
//     fontWeight: "700",
//     fontSize: 14,
//     marginLeft: 6,
//   },

//   // COURSE PLAN MODAL

//   planOverlay: {
//     flex: 1,
//     backgroundColor: "rgba(0,0,0,0.5)",
//     justifyContent: "center",
//     padding: 22,
//   },

//   planContainer: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 16,
//     padding: 20,
//   },

//   planHeading: {
//     fontSize: 20,
//     fontWeight: "700",
//     color: "#1E293B",
//   },

//   planSubtitle: {
//     color: "#64748B",
//     marginTop: 5,
//     marginBottom: 14,
//   },

//   planOption: {
//     borderWidth: 2,
//     borderColor: "#E2E8F0",
//     borderRadius: 10,
//     padding: 12,
//     marginBottom: 9,
//   },

//   selectedPlanOption: {
//     borderColor: PRIMARY,
//     backgroundColor: "#F0FDFA",
//   },

//   planOptionTitle: {
//     color: "#1E293B",
//     fontWeight: "700",
//   },

//   planOptionDescription: {
//     color: "#475569",
//     marginTop: 3,
//   },

//   planNote: {
//     color: "#64748B",
//     fontSize: 12,
//     marginBottom: 12,
//   },

//   enrollButton: {
//     backgroundColor: PRIMARY,
//     borderRadius: 10,
//     padding: 13,
//     alignItems: "center",
//   },

//   enrollButtonText: {
//     color: "#FFFFFF",
//     fontWeight: "700",
//   },

//   planCancel: {
//     padding: 12,
//     alignItems: "center",
//   },

//   planCancelText: {
//     color: "#64748B",
//   },

//   // MODALS

//   modalOverlay: {
//     flex: 1,
//     backgroundColor: "rgba(15, 23, 42, 0.55)",
//     justifyContent: "flex-end",
//   },

//   modalContainer: {
//     backgroundColor: "#FFFFFF",
//     borderTopLeftRadius: 24,
//     borderTopRightRadius: 24,
//     maxHeight: "92%",
//     paddingTop: 8,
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

//   modalTitleArea: {
//     flex: 1,
//   },

//   modalTitle: {
//     fontSize: 20,
//     fontWeight: "800",
//     color: "#0F172A",
//   },

//   modalSubtitle: {
//     fontSize: 13,
//     color: "#64748B",
//     marginTop: 3,
//   },

//   modalCloseButton: {
//     width: 38,
//     height: 38,
//     borderRadius: 19,
//     backgroundColor: "#F1F5F9",
//     justifyContent: "center",
//     alignItems: "center",
//   },

//   modalScrollContent: {
//     padding: 20,
//     paddingBottom: 40,
//   },

//   selectedCourseBox: {
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: "#F8FAFC",
//     borderRadius: 14,
//     padding: 14,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     marginBottom: 14,
//   },

//   selectedCourseIcon: {
//     width: 44,
//     height: 44,
//     borderRadius: 12,
//     backgroundColor: "#EEF2FF",
//     justifyContent: "center",
//     alignItems: "center",
//     marginRight: 12,
//   },

//   selectedCourseInfo: {
//     flex: 1,
//   },

//   selectedCourseLabel: {
//     fontSize: 11,
//     color: "#64748B",
//     fontWeight: "600",
//     marginBottom: 3,
//   },

//   selectedCourseName: {
//     fontSize: 16,
//     color: "#0F172A",
//     fontWeight: "800",
//   },

//   requiredMessage: {
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: "#F0F9FF",
//     borderWidth: 1,
//     borderColor: "#BAE6FD",
//     borderRadius: 12,
//     padding: 12,
//     marginBottom: 18,
//   },

//   requiredMessageText: {
//     flex: 1,
//     fontSize: 12,
//     color: "#0369A1",
//     marginLeft: 8,
//     lineHeight: 18,
//     fontWeight: "500",
//   },

//   inputLabel: {
//     fontSize: 13,
//     fontWeight: "700",
//     color: "#334155",
//     marginBottom: 7,
//     marginTop: 4,
//   },

//   textInput: {
//     minHeight: 48,
//     borderWidth: 1,
//     borderColor: "#CBD5E1",
//     borderRadius: 10,
//     paddingHorizontal: 14,
//     fontSize: 14,
//     color: "#0F172A",
//     backgroundColor: "#FFFFFF",
//     marginBottom: 14,
//   },

//   descriptionInput: {
//     height: 100,
//     paddingTop: 12,
//     textAlignVertical: "top",
//   },

//   filePickerButton: {
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: "#F8FAFC",
//     borderWidth: 1,
//     borderColor: "#CBD5E1",
//     borderStyle: "dashed",
//     borderRadius: 12,
//     padding: 12,
//     minHeight: 70,
//   },

//   fileIconBox: {
//     width: 44,
//     height: 44,
//     borderRadius: 10,
//     backgroundColor: "#EEF2FF",
//     justifyContent: "center",
//     alignItems: "center",
//     marginRight: 12,
//   },

//   filePickerInfo: {
//     flex: 1,
//   },

//   filePickerTitle: {
//     fontSize: 14,
//     fontWeight: "700",
//     color: "#1E293B",
//   },

//   filePickerSubtitle: {
//     fontSize: 12,
//     color: "#64748B",
//     marginTop: 3,
//   },

//   selectedFilesContainer: {
//     marginTop: 14,
//     padding: 12,
//     backgroundColor: "#F8FAFC",
//     borderRadius: 12,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//   },

//   selectedFilesHeading: {
//     fontSize: 13,
//     fontWeight: "700",
//     color: "#334155",
//     marginBottom: 8,
//   },

//   selectedFileRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     paddingVertical: 9,
//     borderBottomWidth: 1,
//     borderBottomColor: "#E2E8F0",
//   },

//   selectedFileName: {
//     flex: 1,
//     fontSize: 12,
//     color: "#475569",
//     marginHorizontal: 9,
//   },

//   allowedFilesText: {
//     fontSize: 11,
//     color: "#94A3B8",
//     marginTop: 7,
//     marginBottom: 20,
//     lineHeight: 17,
//   },

//   uploadButton: {
//     height: 50,
//     borderRadius: 12,
//     backgroundColor: PRIMARY,
//     flexDirection: "row",
//     justifyContent: "center",
//     alignItems: "center",
//   },

//   disabledButton: {
//     opacity: 0.7,
//   },

//   uploadButtonText: {
//     color: "#FFFFFF",
//     fontSize: 14,
//     fontWeight: "800",
//     marginLeft: 8,
//   },

//   cancelButton: {
//     height: 48,
//     justifyContent: "center",
//     alignItems: "center",
//     marginTop: 8,
//   },

//   cancelButtonText: {
//     fontSize: 14,
//     fontWeight: "700",
//     color: "#64748B",
//   },

//   // VIEW CONTENT MODAL

//   contentModalContainer: {
//     backgroundColor: "#FFFFFF",
//     borderTopLeftRadius: 24,
//     borderTopRightRadius: 24,
//     maxHeight: "90%",
//     minHeight: "55%",
//   },

//   contentLoading: {
//     flex: 1,
//     justifyContent: "center",
//     alignItems: "center",
//     minHeight: 300,
//   },

//   contentList: {
//     padding: 20,
//     paddingBottom: 100,
//   },

//   contentCountBox: {
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: "#EEF2FF",
//     borderRadius: 12,
//     paddingHorizontal: 14,
//     paddingVertical: 11,
//     marginBottom: 14,
//   },

//   contentCountText: {
//     fontSize: 13,
//     fontWeight: "700",
//     color: PRIMARY,
//     marginLeft: 8,
//   },

//   contentCard: {
//     backgroundColor: "#FFFFFF",
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     borderRadius: 16,
//     padding: 14,
//     marginBottom: 12,
//   },

//   contentCardTop: {
//     flexDirection: "row",
//     alignItems: "flex-start",
//   },

//   contentFileIcon: {
//     width: 48,
//     height: 48,
//     borderRadius: 12,
//     backgroundColor: "#EEF2FF",
//     justifyContent: "center",
//     alignItems: "center",
//     marginRight: 12,
//   },

//   contentInfo: {
//     flex: 1,
//   },

//   contentTitle: {
//     fontSize: 16,
//     fontWeight: "800",
//     color: "#0F172A",
//     marginBottom: 6,
//   },

//   contentDescription: {
//     fontSize: 13,
//     color: "#64748B",
//     lineHeight: 19,
//     marginBottom: 9,
//   },

//   fileNameRow: {
//     flexDirection: "row",
//     alignItems: "flex-start",
//     marginTop: 3,
//   },

//   contentFileName: {
//     flex: 1,
//     fontSize: 12,
//     color: "#475569",
//     marginLeft: 5,
//   },

//   dateRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     marginTop: 7,
//   },

//   contentDate: {
//     fontSize: 11,
//     color: "#94A3B8",
//     marginLeft: 5,
//   },

//   openFileButton: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//     backgroundColor: PRIMARY,
//     borderRadius: 10,
//     paddingVertical: 11,
//     marginTop: 12,
//   },

//   openFileText: {
//     color: "#FFFFFF",
//     fontSize: 13,
//     fontWeight: "800",
//     marginLeft: 6,
//   },

//   contentActions: {
//     flexDirection: "row",
//     gap: 10,
//     marginTop: 10,
//   },

//   editContentButton: {
//     flex: 1,
//     flexDirection: "row",
//     justifyContent: "center",
//     alignItems: "center",
//     backgroundColor: "#0284C7",
//     borderRadius: 10,
//     paddingVertical: 11,
//   },

//   deleteContentButton: {
//     flex: 1,
//     flexDirection: "row",
//     justifyContent: "center",
//     alignItems: "center",
//     backgroundColor: "#DC2626",
//     borderRadius: 10,
//     paddingVertical: 11,
//   },

//   actionButtonText: {
//     color: "#FFFFFF",
//     fontSize: 13,
//     fontWeight: "800",
//     marginLeft: 6,
//   },

//   noContentBox: {
//     alignItems: "center",
//     justifyContent: "center",
//     paddingHorizontal: 25,
//     paddingVertical: 55,
//   },

//   noContentIcon: {
//     width: 76,
//     height: 76,
//     borderRadius: 38,
//     backgroundColor: "#F1F5F9",
//     justifyContent: "center",
//     alignItems: "center",
//     marginBottom: 16,
//   },

//   noContentTitle: {
//     fontSize: 18,
//     fontWeight: "800",
//     color: "#1E293B",
//   },

//   noContentText: {
//     fontSize: 13,
//     color: "#64748B",
//     textAlign: "center",
//     lineHeight: 19,
//     marginTop: 7,
//   },

//   contentCloseButton: {
//     position: "absolute",
//     bottom: 15,
//     left: 20,
//     right: 20,
//     height: 48,
//     borderRadius: 12,
//     backgroundColor: "#F1F5F9",
//     justifyContent: "center",
//     alignItems: "center",
//   },

//   contentCloseButtonText: {
//     fontSize: 14,
//     fontWeight: "800",
//     color: "#475569",
//   },

//   // EDIT MODAL

//   currentFileBox: {
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: "#F8FAFC",
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     borderRadius: 10,
//     padding: 12,
//     marginBottom: 15,
//   },

//   currentFileName: {
//     flex: 1,
//     fontSize: 13,
//     color: "#475569",
//     marginLeft: 10,
//   },

//   removeReplacementButton: {
//     flexDirection: "row",
//     alignItems: "center",
//     alignSelf: "flex-start",
//     marginTop: 10,
//     paddingVertical: 5,
//   },

//   removeReplacementText: {
//     color: "#DC2626",
//     fontSize: 12,
//     fontWeight: "600",
//     marginLeft: 5,
//   },

//   // BOTTOM NAVIGATION

//   bottomNav: {
//     flexDirection: "row",
//     justifyContent: "space-around",
//     alignItems: "center",
//     height: 64,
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
//     alignItems: "center",
//     justifyContent: "center",
//   },

//   activeNavIndicator: {
//     alignItems: "center",
//   },

//   navText: {
//     fontSize: 11,
//     color: "#94A3B8",
//     fontWeight: "500",
//     marginTop: 3,
//   },

//   navTextActive: {
//     fontSize: 11,
//     color: PRIMARY,
//     fontWeight: "700",
//     marginTop: 3,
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
// //   TextInput,
// //   StatusBar,
// //   Platform,
// //   ActivityIndicator,
// //   Modal,
// //   Linking,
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
// // const MAX_UPLOAD_SIZE = 100 * 1024 * 1024;

// // const ALLOWED_EXTENSIONS = [
// //   ".pdf",
// //   ".doc",
// //   ".docx",
// //   ".jpg",
// //   ".jpeg",
// //   ".png",
// // ];

// // const StudentAddCourses = ({ navigation }) => {
// //   // =====================================================
// //   // COURSES
// //   // =====================================================

// //   const [myCourses, setMyCourses] = useState([]);
// //   const [availableCourses, setAvailableCourses] = useState([]);

// //   const [showCourses, setShowCourses] = useState(false);
// //   const [searchQuery, setSearchQuery] = useState("");

// //   const [loading, setLoading] = useState(false);
// //   const [addingId, setAddingId] = useState(null);

// //   const [planCourse, setPlanCourse] = useState(null);
// //   const [chosenPlan, setChosenPlan] = useState(null);

// //   const coursePlans = [
// //     {
// //       key: "normal",
// //       title: "Normal",
// //       description: "16 weeks · 1 class per week",
// //     },
// //     {
// //       key: "fast8",
// //       title: "Fast track",
// //       description: "8 weeks · 2 classes per week",
// //     },
// //     {
// //       key: "fast4",
// //       title: "Fast track",
// //       description: "4 weeks · 4 classes per week",
// //     },
// //   ];

// //   // =====================================================
// //   // UPLOAD COURSE CONTENT
// //   // =====================================================

// //   const [showContentModal, setShowContentModal] = useState(false);
// //   const [selectedCourse, setSelectedCourse] = useState(null);

// //   const [contentDescription, setContentDescription] = useState("");
// //   const [selectedFiles, setSelectedFiles] = useState([]);
// //   const [uploadingContent, setUploadingContent] = useState(false);

// //   // =====================================================
// //   // VIEW COURSE CONTENT
// //   // =====================================================

// //   const [showCourseContentModal, setShowCourseContentModal] =
// //     useState(false);

// //   const [courseContent, setCourseContent] = useState([]);
// //   const [selectedContentCourse, setSelectedContentCourse] = useState(null);
// //   const [loadingCourseContent, setLoadingCourseContent] = useState(false);

// //   // =====================================================
// //   // UPDATE COURSE CONTENT
// //   // =====================================================

// //   const [showEditModal, setShowEditModal] = useState(false);
// //   const [editingContent, setEditingContent] = useState(null);

// //   const [editTitle, setEditTitle] = useState("");
// //   const [editDescription, setEditDescription] = useState("");
// //   const [editFile, setEditFile] = useState(null);
// //   const [updatingContent, setUpdatingContent] = useState(false);

// //   // =====================================================
// //   // DELETE COURSE CONTENT
// //   // =====================================================

// //   const [deletingContentId, setDeletingContentId] = useState(null);

// //   // =====================================================
// //   // INITIAL LOAD
// //   // =====================================================

// //   useEffect(() => {
// //     fetchMyCourses();
// //   }, []);

// //   // =====================================================
// //   // GET TOKEN
// //   // =====================================================

// //   const getToken = async () => {
// //     const token = await AsyncStorage.getItem("token");

// //     if (!token) {
// //       Alert.alert(
// //         "Login Required",
// //         "Your login session has expired. Please login again."
// //       );

// //       return null;
// //     }

// //     return token;
// //   };

// //   // =====================================================
// //   // SAFE JSON RESPONSE
// //   // =====================================================

// //   const readJsonResponse = async (response) => {
// //     try {
// //       return await response.json();
// //     } catch {
// //       return {};
// //     }
// //   };

// //   // =====================================================
// //   // FETCH MY COURSES
// //   // =====================================================

// //   const fetchMyCourses = async () => {
// //     try {
// //       setLoading(true);

// //       const token = await getToken();

// //       if (!token) return;

// //       const res = await fetch(
// //         `${BASE_URL}/Student/my-courses-for-student-add-courses`,
// //         {
// //           method: "GET",
// //           headers: {
// //             Authorization: `Bearer ${token}`,
// //             Accept: "application/json",
// //           },
// //         }
// //       );

// //       const data = await readJsonResponse(res);

// //       console.log("MY COURSES RESPONSE:", data);

// //       if (res.ok) {
// //         const courses = Array.isArray(data)
// //           ? data
// //           : Array.isArray(data?.data)
// //           ? data.data
// //           : [];

// //         setMyCourses(courses);
// //       } else {
// //         Alert.alert(
// //           "Error",
// //           data?.message || "Unable to fetch your courses."
// //         );
// //       }
// //     } catch (error) {
// //       console.log("FETCH MY COURSES ERROR:", error);

// //       Alert.alert("Network Error", "Unable to connect to server.");
// //     } finally {
// //       setLoading(false);
// //     }
// //   };

// //   // =====================================================
// //   // OPEN COURSE CATALOG
// //   // =====================================================

// //   const openCourseCatalog = () => {
// //     setSearchQuery("");
// //     setAvailableCourses([]);
// //     setShowCourses(true);
// //   };

// //   // =====================================================
// //   // FETCH COURSES FROM BACKEND
// //   // GET /Student/all-courses?search=
// //   // =====================================================

// //   const fetchAllCourses = async (search = "") => {
// //     try {
// //       setLoading(true);

// //       const token = await getToken();

// //       if (!token) {
// //         setShowCourses(false);
// //         return;
// //       }

// //       const trimmedSearch = search.trim();

// //       const url = trimmedSearch
// //         ? `${BASE_URL}/Student/all-courses?search=${encodeURIComponent(
// //             trimmedSearch
// //           )}`
// //         : `${BASE_URL}/Student/all-courses`;

// //       const res = await fetch(url, {
// //         method: "GET",
// //         headers: {
// //           Authorization: `Bearer ${token}`,
// //           Accept: "application/json",
// //         },
// //       });

// //       const responseData = await readJsonResponse(res);

// //       console.log("ALL COURSES RESPONSE:", responseData);

// //       if (res.ok && responseData?.success !== false) {
// //         const courses = Array.isArray(responseData?.data)
// //           ? responseData.data
// //           : Array.isArray(responseData)
// //           ? responseData
// //           : [];

// //         setAvailableCourses(courses);
// //       } else {
// //         setAvailableCourses([]);

// //         Alert.alert(
// //           "Error",
// //           responseData?.message || "Unable to load courses."
// //         );
// //       }
// //     } catch (error) {
// //       console.log("FETCH ALL COURSES ERROR:", error);

// //       setAvailableCourses([]);

// //       Alert.alert("Network Error", "Unable to connect to server.");
// //     } finally {
// //       setLoading(false);
// //     }
// //   };

// //   // =====================================================
// //   // SERVER SEARCH WITH DEBOUNCE
// //   // =====================================================

// //   useEffect(() => {
// //     if (!showCourses) return;

// //     const timer = setTimeout(() => {
// //       fetchAllCourses(searchQuery);
// //     }, 400);

// //     return () => clearTimeout(timer);
// //   }, [searchQuery, showCourses]);

// //   // =====================================================
// //   // COURSE CODES
// //   // =====================================================

// //   const getCourseCodes = (course) => {
// //     if (!Array.isArray(course?.course_codes)) return [];

// //     return course.course_codes;
// //   };

// //   // =====================================================
// //   // FETCH COURSE CONTENT
// //   // GET /Student/my-course-content/{courseId}
// //   // =====================================================

// //   const fetchCourseContent = async (course) => {
// //     if (!course?.course_id) {
// //       Alert.alert("Error", "Course information is missing.");
// //       return;
// //     }

// //     setSelectedContentCourse(course);
// //     setCourseContent([]);
// //     setShowCourseContentModal(true);
// //     setLoadingCourseContent(true);

// //     try {
// //       const token = await getToken();

// //       if (!token) {
// //         setShowCourseContentModal(false);
// //         return;
// //       }

// //       const url = `${BASE_URL}/Student/my-course-content/${course.course_id}`;

// //       const res = await fetch(url, {
// //         method: "GET",
// //         headers: {
// //           Authorization: `Bearer ${token}`,
// //           Accept: "application/json",
// //         },
// //       });

// //       const data = await readJsonResponse(res);

// //       console.log("COURSE CONTENT RESPONSE:", data);

// //       if (res.ok) {
// //         const content = Array.isArray(data?.data)
// //           ? data.data
// //           : Array.isArray(data)
// //           ? data
// //           : [];

// //         setCourseContent(content);
// //       } else {
// //         setCourseContent([]);

// //         Alert.alert(
// //           "Error",
// //           data?.message || "Unable to fetch course content."
// //         );
// //       }
// //     } catch (error) {
// //       console.log("FETCH COURSE CONTENT ERROR:", error);

// //       setCourseContent([]);

// //       Alert.alert(
// //         "Network Error",
// //         "Unable to connect to server while fetching course content."
// //       );
// //     } finally {
// //       setLoadingCourseContent(false);
// //     }
// //   };

// //   // =====================================================
// //   // GET FILE URL
// //   // =====================================================

// //   const getFileUrl = (filePath) => {
// //     if (!filePath) return null;

// //     if (
// //       filePath.startsWith("http://") ||
// //       filePath.startsWith("https://")
// //     ) {
// //       return filePath;
// //     }

// //     const cleanPath = filePath.replace(/^\/+/, "");
// //     const serverRoot = BASE_URL.replace(/\/api\/?$/i, "");

// //     return `${serverRoot}/${cleanPath}`;
// //   };

// //   // =====================================================
// //   // OPEN COURSE CONTENT FILE
// //   // =====================================================

// //   const openCourseContentFile = async (content) => {
// //     try {
// //       const filePath = content?.file_path;

// //       if (!filePath) {
// //         Alert.alert("File Not Found", "File path is not available.");
// //         return;
// //       }

// //       const fileUrl = getFileUrl(filePath);

// //       if (!fileUrl) {
// //         Alert.alert("File Error", "Unable to create file URL.");
// //         return;
// //       }

// //       const supported = await Linking.canOpenURL(fileUrl);

// //       if (!supported) {
// //         Alert.alert(
// //           "Unable to Open",
// //           "This file cannot be opened on your device."
// //         );

// //         return;
// //       }

// //       await Linking.openURL(fileUrl);
// //     } catch (error) {
// //       console.log("OPEN FILE ERROR:", error);

// //       Alert.alert("File Error", "Unable to open course content file.");
// //     }
// //   };

// //   // =====================================================
// //   // CLOSE COURSE CONTENT MODAL
// //   // =====================================================

// //   const closeCourseContentModal = () => {
// //     if (loadingCourseContent || updatingContent || deletingContentId) {
// //       return;
// //     }

// //     setShowCourseContentModal(false);
// //     setSelectedContentCourse(null);
// //     setCourseContent([]);
// //   };

// //   // =====================================================
// //   // ADD COURSE
// //   // =====================================================

// //   const addCourse = async (course, planKey) => {
// //     if (!planKey) {
// //       Alert.alert(
// //         "Choose a plan",
// //         "Select a course plan before enrolling."
// //       );

// //       return;
// //     }

// //     if (!course?.course_id) {
// //       Alert.alert("Error", "Invalid course information.");
// //       return;
// //     }

// //     try {
// //       setAddingId(course.course_id);

// //       const token = await getToken();

// //       if (!token) return;

// //       const res = await fetch(`${BASE_URL}/Student/add-courses`, {
// //         method: "POST",
// //         headers: {
// //           "Content-Type": "application/json",
// //           Authorization: `Bearer ${token}`,
// //           Accept: "application/json",
// //         },
// //         body: JSON.stringify({
// //           courseIds: [course.course_id],
// //           planKey,
// //         }),
// //       });

// //       const data = await readJsonResponse(res);

// //       console.log("ADD COURSE RESPONSE:", data);

// //       if (res.ok) {
// //         setPlanCourse(null);
// //         setChosenPlan(null);
// //         setSelectedCourse(course);

// //         setContentDescription("");
// //         setSelectedFiles([]);

// //         setShowCourses(false);
// //         setAvailableCourses([]);
// //         setSearchQuery("");

// //         setShowContentModal(true);

// //         await fetchMyCourses();
// //       } else {
// //         Alert.alert(
// //           "Error",
// //           data?.message || "Unable to add course."
// //         );
// //       }
// //     } catch (error) {
// //       console.log("ADD COURSE ERROR:", error);

// //       Alert.alert("Error", "Unable to connect to server.");
// //     } finally {
// //       setAddingId(null);
// //     }
// //   };

// //   // =====================================================
// //   // MIME TYPE
// //   // =====================================================

// //   const getMimeTypeFromFileName = (fileName) => {
// //     if (!fileName) return "application/octet-stream";

// //     const extension = fileName.split(".").pop()?.toLowerCase();

// //     switch (extension) {
// //       case "pdf":
// //         return "application/pdf";

// //       case "doc":
// //         return "application/msword";

// //       case "docx":
// //         return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

// //       case "jpg":
// //       case "jpeg":
// //         return "image/jpeg";

// //       case "png":
// //         return "image/png";

// //       default:
// //         return "application/octet-stream";
// //     }
// //   };

// //   // =====================================================
// //   // GET FILE EXTENSION
// //   // =====================================================

// //   const getFileExtension = (fileName) => {
// //     const index = String(fileName || "").lastIndexOf(".");

// //     return index >= 0
// //       ? String(fileName).substring(index).toLowerCase()
// //       : "";
// //   };

// //   // =====================================================
// //   // VALIDATE SELECTED FILES
// //   // =====================================================

// //   const validateFiles = (files) => {
// //     if (!files || files.length === 0) {
// //       return "Please select at least one file.";
// //     }

// //     let totalSize = 0;

// //     for (const file of files) {
// //       if (!file?.uri) {
// //         return "One of the selected files has an invalid URI.";
// //       }

// //       if (!file.name) {
// //         return "One of the selected files has no filename.";
// //       }

// //       const extension = getFileExtension(file.name);

// //       if (!ALLOWED_EXTENSIONS.includes(extension)) {
// //         return `${file.name} has an invalid file format.`;
// //       }

// //       if (file.size > MAX_UPLOAD_SIZE) {
// //         return `${file.name} exceeds the 100 MB limit.`;
// //       }

// //       totalSize += Number(file.size || 0);
// //     }

// //     if (totalSize > MAX_UPLOAD_SIZE) {
// //       return "Total upload size cannot exceed 100 MB.";
// //     }

// //     return null;
// //   };

// //   // =====================================================
// //   // PREPARE FILES USING DOCUMENT PICKER
// //   // =====================================================

// //   const preparePickedFiles = async (results) => {
// //     const copyResults = await keepLocalCopy({
// //       files: results.map((file, index) => ({
// //         uri: file.uri,
// //         fileName: file.name || `course_content_${Date.now()}_${index}`,
// //       })),
// //       destination: "cachesDirectory",
// //     });

// //     const preparedFiles = [];

// //     for (let i = 0; i < copyResults.length; i++) {
// //       const copyResult = copyResults[i];
// //       const originalFile = results[i];

// //       if (!copyResult || copyResult.status !== "success") {
// //         throw new Error(
// //           copyResult?.copyError || `Unable to prepare ${originalFile.name}.`
// //         );
// //       }

// //       if (!copyResult.localUri) {
// //         throw new Error("Local file URI is missing.");
// //       }

// //       const fileName =
// //         originalFile.name || `course_content_${Date.now()}_${i}`;

// //       preparedFiles.push({
// //         uri: copyResult.localUri,
// //         name: fileName,
// //         type:
// //           originalFile.type ||
// //           getMimeTypeFromFileName(fileName),
// //         size: Number(originalFile.size || 0),
// //       });
// //     }

// //     return preparedFiles;
// //   };

// //   // =====================================================
// //   // PICK MULTIPLE COURSE CONTENT FILES
// //   // =====================================================

// //   const pickCourseContent = async () => {
// //     try {
// //       const results = await pick({
// //         type: [
// //           types.pdf,
// //           types.doc,
// //           types.docx,
// //           types.images,
// //         ],
// //         allowMultiSelection: true,
// //         allowVirtualFiles: false,
// //       });

// //       if (!results || results.length === 0) return;

// //       const preparedFiles = await preparePickedFiles(results);

// //       const combinedFiles = [...selectedFiles, ...preparedFiles];

// //       const validationError = validateFiles(combinedFiles);

// //       if (validationError) {
// //         Alert.alert("Invalid Files", validationError);
// //         return;
// //       }

// //       setSelectedFiles(combinedFiles);

// //       Alert.alert(
// //         "Files Selected",
// //         `${preparedFiles.length} file(s) added successfully.`
// //       );
// //     } catch (error) {
// //       if (
// //         isErrorWithCode(error) &&
// //         error.code === errorCodes.OPERATION_CANCELED
// //       ) {
// //         return;
// //       }

// //       console.log("FILE PICKER ERROR:", error);

// //       Alert.alert(
// //         "File Error",
// //         error?.message || "Unable to select files."
// //       );
// //     }
// //   };

// //   // =====================================================
// //   // REMOVE SELECTED UPLOAD FILE
// //   // =====================================================

// //   const removeSelectedFile = (index) => {
// //     setSelectedFiles((previous) =>
// //       previous.filter((_, i) => i !== index)
// //     );
// //   };

// //   // =====================================================
// //   // UPLOAD COURSE CONTENT
// //   //
// //   // POST /Student/upload-course-content
// //   //
// //   // Backend DTO:
// //   // course_id
// //   // description
// //   // files (multiple)
// //   //
// //   // IMPORTANT:
// //   // Backend automatically generates title from filename.
// //   // =====================================================

// //   const uploadCourseContent = async () => {
// //     if (!selectedCourse?.course_id) {
// //       Alert.alert("Error", "Course information is missing.");
// //       return;
// //     }

// //     if (selectedFiles.length === 0) {
// //       Alert.alert(
// //         "Required",
// //         "Please select at least one Course Content file."
// //       );

// //       return;
// //     }

// //     const validationError = validateFiles(selectedFiles);

// //     if (validationError) {
// //       Alert.alert("Invalid Files", validationError);
// //       return;
// //     }

// //     try {
// //       const token = await getToken();

// //       if (!token) return;

// //       setUploadingContent(true);

// //       const uploadUrl = `${BASE_URL}/Student/upload-course-content`;

// //       const formData = [
// //         {
// //           name: "course_id",
// //           data: String(selectedCourse.course_id),
// //         },
// //         {
// //           name: "description",
// //           data: contentDescription.trim(),
// //         },
// //       ];

// //       // Send all selected files using the SAME field name: files
// //       selectedFiles.forEach((file) => {
// //         const filePath = file.uri.startsWith("file://")
// //           ? file.uri.replace("file://", "")
// //           : file.uri;

// //         formData.push({
// //           name: "files",
// //           filename: file.name,
// //           type:
// //             file.type ||
// //             getMimeTypeFromFileName(file.name),
// //           data: ReactNativeBlobUtil.wrap(filePath),
// //         });
// //       });

// //       console.log("UPLOADING COURSE:", selectedCourse.course_id);
// //       console.log("TOTAL FILES:", selectedFiles.length);

// //       const response = await ReactNativeBlobUtil.fetch(
// //         "POST",
// //         uploadUrl,
// //         {
// //           Authorization: `Bearer ${token}`,
// //           Accept: "application/json",
// //           "Content-Type": "multipart/form-data",
// //         },
// //         formData
// //       );

// //       const status = response.info().status;

// //       let data = {};

// //       try {
// //         data = response.data
// //           ? JSON.parse(response.data)
// //           : {};
// //       } catch (error) {
// //         console.log("UPLOAD JSON PARSE ERROR:", error);
// //       }

// //       console.log("UPLOAD STATUS:", status);
// //       console.log("UPLOAD RESPONSE:", data);

// //       if (status >= 200 && status < 300) {
// //         const uploadedCount =
// //           data?.totalUploaded || selectedFiles.length;

// //         Alert.alert(
// //           "Success",
// //           `${data?.message || "Course content uploaded successfully."}\n\nFiles uploaded: ${uploadedCount}`,
// //           [
// //             {
// //               text: "OK",
// //               onPress: async () => {
// //                 setShowContentModal(false);
// //                 setSelectedCourse(null);
// //                 setContentDescription("");
// //                 setSelectedFiles([]);

// //                 await fetchMyCourses();
// //               },
// //             },
// //           ]
// //         );
// //       } else {
// //         Alert.alert(
// //           "Upload Failed",
// //           data?.message ||
// //             data?.title ||
// //             data?.error ||
// //             response.data ||
// //             `Upload failed. HTTP ${status}`
// //         );
// //       }
// //     } catch (error) {
// //       console.log("BLOB UPLOAD ERROR:", error);

// //       Alert.alert(
// //         "Upload Error",
// //         error?.message || "Unable to upload course content."
// //       );
// //     } finally {
// //       setUploadingContent(false);
// //     }
// //   };

// //   // =====================================================
// //   // CLOSE UPLOAD MODAL
// //   // =====================================================

// //   const closeContentModal = () => {
// //     if (uploadingContent) return;

// //     Alert.alert(
// //       "Course Content Required",
// //       "Course Content is required for this course. Are you sure you want to close?",
// //       [
// //         {
// //           text: "Continue Uploading",
// //           style: "cancel",
// //         },
// //         {
// //           text: "Close",
// //           style: "destructive",
// //           onPress: () => {
// //             setShowContentModal(false);
// //             setSelectedCourse(null);
// //             setContentDescription("");
// //             setSelectedFiles([]);
// //           },
// //         },
// //       ]
// //     );
// //   };

// //   // =====================================================
// //   // UPDATE: OPEN EDIT MODAL
// //   // =====================================================

// //   const openEditContent = (item) => {
// //     setEditingContent(item);

// //     setEditTitle(item?.title || "");
// //     setEditDescription(item?.description || "");
// //     setEditFile(null);

// //     setShowEditModal(true);
// //   };

// //   // =====================================================
// //   // PICK REPLACEMENT FILE
// //   // =====================================================

// //   const pickReplacementFile = async () => {
// //     try {
// //       const results = await pick({
// //         type: [
// //           types.pdf,
// //           types.doc,
// //           types.docx,
// //           types.images,
// //         ],
// //         allowMultiSelection: false,
// //         allowVirtualFiles: false,
// //       });

// //       if (!results || results.length === 0) return;

// //       const preparedFiles = await preparePickedFiles(results);

// //       const file = preparedFiles[0];

// //       const validationError = validateFiles([file]);

// //       if (validationError) {
// //         Alert.alert("Invalid File", validationError);
// //         return;
// //       }

// //       setEditFile(file);
// //     } catch (error) {
// //       if (
// //         isErrorWithCode(error) &&
// //         error.code === errorCodes.OPERATION_CANCELED
// //       ) {
// //         return;
// //       }

// //       console.log("REPLACEMENT FILE PICKER ERROR:", error);

// //       Alert.alert(
// //         "File Error",
// //         error?.message || "Unable to select replacement file."
// //       );
// //     }
// //   };

// //   // =====================================================
// //   // UPDATE COURSE CONTENT
// //   //
// //   // PUT /Student/update-course-content/{contentId}
// //   //
// //   // Backend DTO:
// //   // title (optional)
// //   // description (optional)
// //   // file (optional - singular)
// //   // =====================================================

// //   const updateCourseContent = async () => {
// //     if (!editingContent?.content_id) {
// //       Alert.alert("Error", "Content information is missing.");
// //       return;
// //     }

// //     if (!editTitle.trim()) {
// //       Alert.alert("Required", "Title cannot be empty.");
// //       return;
// //     }

// //     if (editFile) {
// //       const validationError = validateFiles([editFile]);

// //       if (validationError) {
// //         Alert.alert("Invalid File", validationError);
// //         return;
// //       }
// //     }

// //     try {
// //       const token = await getToken();

// //       if (!token) return;

// //       setUpdatingContent(true);

// //       const url = `${BASE_URL}/Student/update-course-content/${editingContent.content_id}`;

// //       const formData = [
// //         {
// //           name: "title",
// //           data: editTitle.trim(),
// //         },
// //         {
// //           name: "description",
// //           data: editDescription.trim(),
// //         },
// //       ];

// //       // Update API uses "file" singular, not "files".
// //       if (editFile) {
// //         const filePath = editFile.uri.startsWith("file://")
// //           ? editFile.uri.replace("file://", "")
// //           : editFile.uri;

// //         formData.push({
// //           name: "file",
// //           filename: editFile.name,
// //           type:
// //             editFile.type ||
// //             getMimeTypeFromFileName(editFile.name),
// //           data: ReactNativeBlobUtil.wrap(filePath),
// //         });
// //       }

// //       const response = await ReactNativeBlobUtil.fetch(
// //         "PUT",
// //         url,
// //         {
// //           Authorization: `Bearer ${token}`,
// //           Accept: "application/json",
// //           "Content-Type": "multipart/form-data",
// //         },
// //         formData
// //       );

// //       const status = response.info().status;

// //       let data = {};

// //       try {
// //         data = response.data
// //           ? JSON.parse(response.data)
// //           : {};
// //       } catch (error) {
// //         console.log("UPDATE JSON PARSE ERROR:", error);
// //       }

// //       console.log("UPDATE CONTENT STATUS:", status);
// //       console.log("UPDATE CONTENT RESPONSE:", data);

// //       if (status >= 200 && status < 300) {
// //         Alert.alert(
// //           "Success",
// //           data?.message || "Course content updated successfully.",
// //           [
// //             {
// //               text: "OK",
// //               onPress: async () => {
// //                 setShowEditModal(false);
// //                 setEditingContent(null);
// //                 setEditTitle("");
// //                 setEditDescription("");
// //                 setEditFile(null);

// //                 if (selectedContentCourse) {
// //                   await fetchCourseContent(selectedContentCourse);
// //                 }
// //               },
// //             },
// //           ]
// //         );
// //       } else {
// //         Alert.alert(
// //           "Update Failed",
// //           data?.message ||
// //             data?.title ||
// //             response.data ||
// //             `Update failed. HTTP ${status}`
// //         );
// //       }
// //     } catch (error) {
// //       console.log("UPDATE COURSE CONTENT ERROR:", error);

// //       Alert.alert(
// //         "Update Error",
// //         error?.message || "Unable to update course content."
// //       );
// //     } finally {
// //       setUpdatingContent(false);
// //     }
// //   };

// //   // =====================================================
// //   // CLOSE EDIT MODAL
// //   // =====================================================

// //   const closeEditModal = () => {
// //     if (updatingContent) return;

// //     setShowEditModal(false);
// //     setEditingContent(null);
// //     setEditTitle("");
// //     setEditDescription("");
// //     setEditFile(null);
// //   };

// //   // =====================================================
// //   // DELETE COURSE CONTENT
// //   //
// //   // DELETE /Student/delete-course-content/{contentId}
// //   // =====================================================

// //   const deleteCourseContent = (item) => {
// //     if (!item?.content_id) {
// //       Alert.alert("Error", "Content information is missing.");
// //       return;
// //     }

// //     Alert.alert(
// //       "Delete Course Content",
// //       `Are you sure you want to delete "${item.title || item.file_name}"?`,
// //       [
// //         {
// //           text: "Cancel",
// //           style: "cancel",
// //         },
// //         {
// //           text: "Delete",
// //           style: "destructive",
// //           onPress: async () => {
// //             try {
// //               setDeletingContentId(item.content_id);

// //               const token = await getToken();

// //               if (!token) return;

// //               const url = `${BASE_URL}/Student/delete-course-content/${item.content_id}`;

// //               const res = await fetch(url, {
// //                 method: "DELETE",
// //                 headers: {
// //                   Authorization: `Bearer ${token}`,
// //                   Accept: "application/json",
// //                 },
// //               });

// //               const data = await readJsonResponse(res);

// //               console.log("DELETE CONTENT RESPONSE:", data);

// //               if (res.ok) {
// //                 setCourseContent((previous) =>
// //                   previous.filter(
// //                     (content) =>
// //                       content.content_id !== item.content_id
// //                   )
// //                 );

// //                 Alert.alert(
// //                   "Success",
// //                   data?.message || "Course content deleted successfully."
// //                 );
// //               } else {
// //                 Alert.alert(
// //                   "Delete Failed",
// //                   data?.message || "Unable to delete course content."
// //                 );
// //               }
// //             } catch (error) {
// //               console.log("DELETE COURSE CONTENT ERROR:", error);

// //               Alert.alert(
// //                 "Delete Error",
// //                 "Unable to connect to server."
// //               );
// //             } finally {
// //               setDeletingContentId(null);
// //             }
// //           },
// //         },
// //       ]
// //     );
// //   };

// //   // =====================================================
// //   // FILE NAME
// //   // =====================================================

// //   const getFileName = () => {
// //     if (!selectedFiles.length) return "No files selected";

// //     return `${selectedFiles.length} file(s) selected`;
// //   };

// //   // =====================================================
// //   // FORMAT DATE
// //   // =====================================================

// //   const formatDate = (dateValue) => {
// //     if (!dateValue) return "Date not available";

// //     try {
// //       const date = new Date(dateValue);

// //       if (Number.isNaN(date.getTime())) {
// //         return String(dateValue);
// //       }

// //       return date.toLocaleDateString("en-GB", {
// //         day: "2-digit",
// //         month: "short",
// //         year: "numeric",
// //       });
// //     } catch {
// //       return String(dateValue);
// //     }
// //   };

// //   // =====================================================
// //   // FILE ICON
// //   // =====================================================

// //   const getFileIcon = (fileName) => {
// //     const name = String(fileName || "").toLowerCase();

// //     if (name.endsWith(".pdf")) return "picture-as-pdf";

// //     if (
// //       name.endsWith(".jpg") ||
// //       name.endsWith(".jpeg") ||
// //       name.endsWith(".png")
// //     ) {
// //       return "image";
// //     }

// //     if (name.endsWith(".doc") || name.endsWith(".docx")) {
// //       return "description";
// //     }

// //     return "insert-drive-file";
// //   };

// //   // =====================================================
// //   // RENDER COURSE CODES
// //   // =====================================================

// //   const renderCourseCodes = (course) => {
// //     const codes = getCourseCodes(course);

// //     if (codes.length === 0) {
// //       return (
// //         <Text style={styles.noCodesText}>
// //           No course code available
// //         </Text>
// //       );
// //     }

// //     return (
// //       <View style={styles.codesContainer}>
// //         {codes.map((code, index) => (
// //           <View
// //             key={code.course_code_id || index}
// //             style={styles.codeBox}
// //           >
// //             <View style={styles.codeHeader}>
// //               <Icon
// //                 name="confirmation-number"
// //                 size={14}
// //                 color={PRIMARY}
// //               />

// //               <Text style={styles.courseCodeText}>
// //                 {code.course_code || "Code not available"}
// //               </Text>
// //             </View>

// //             {code.institute ? (
// //               <Text style={styles.codeDetail}>
// //                 Institute: {code.institute}
// //               </Text>
// //             ) : null}

// //             {code.program ? (
// //               <Text style={styles.codeDetail}>
// //                 Program: {code.program}
// //               </Text>
// //             ) : null}

// //             {code.description ? (
// //               <Text style={styles.codeDescription}>
// //                 {code.description}
// //               </Text>
// //             ) : null}
// //           </View>
// //         ))}
// //       </View>
// //     );
// //   };

// //   // =====================================================
// //   // UI
// //   // =====================================================

// //   return (
// //     <SafeAreaView style={styles.container}>
// //       <StatusBar
// //         backgroundColor="#FFFFFF"
// //         barStyle="dark-content"
// //       />

// //       {/* HEADER */}

// //       <View style={styles.header}>
// //         <TouchableOpacity
// //           style={styles.iconButton}
// //           activeOpacity={0.7}
// //           onPress={() => navigation.navigate("StudentDrawer")}
// //         >
// //           <Icon name="menu" size={24} color="#1E293B" />
// //         </TouchableOpacity>

// //         <View style={styles.headerCenter}>
// //           <Image
// //             source={require("../../../assets/images/logo.png")}
// //             style={styles.logoImage}
// //           />

// //           <Text style={styles.logoText}>House of Tutor</Text>
// //         </View>

// //         <View style={{ width: 40 }} />
// //       </View>

// //       {/* =====================================================
// //           COURSE PLAN MODAL
// //       ===================================================== */}

// //       <Modal
// //         visible={!!planCourse}
// //         transparent
// //         animationType="fade"
// //         onRequestClose={() => {
// //           if (!addingId) setPlanCourse(null);
// //         }}
// //       >
// //         <View style={styles.planOverlay}>
// //           <View style={styles.planContainer}>
// //             <Text style={styles.planHeading}>
// //               Choose your course plan
// //             </Text>

// //             <Text style={styles.planSubtitle}>
// //               {planCourse?.course_name} · 16 classes total
// //             </Text>

// //             {coursePlans.map((plan) => (
// //               <TouchableOpacity
// //                 key={plan.key}
// //                 disabled={!!addingId}
// //                 onPress={() => setChosenPlan(plan.key)}
// //                 accessibilityRole="radio"
// //                 accessibilityState={{
// //                   checked: chosenPlan === plan.key,
// //                 }}
// //                 style={[
// //                   styles.planOption,
// //                   chosenPlan === plan.key && styles.selectedPlanOption,
// //                 ]}
// //               >
// //                 <Text style={styles.planOptionTitle}>
// //                   {plan.title}
// //                 </Text>

// //                 <Text style={styles.planOptionDescription}>
// //                   {plan.description}
// //                 </Text>
// //               </TouchableOpacity>
// //             ))}

// //             <Text style={styles.planNote}>
// //               Your tutor and you must have enough matching weekly
// //               availability.
// //             </Text>

// //             <TouchableOpacity
// //               disabled={!chosenPlan || !!addingId}
// //               onPress={() => addCourse(planCourse, chosenPlan)}
// //               style={[
// //                 styles.enrollButton,
// //                 (!chosenPlan || addingId) && styles.disabledButton,
// //               ]}
// //             >
// //               {addingId ? (
// //                 <ActivityIndicator color="#FFFFFF" />
// //               ) : (
// //                 <Text style={styles.enrollButtonText}>
// //                   Enroll
// //                 </Text>
// //               )}
// //             </TouchableOpacity>

// //             <TouchableOpacity
// //               disabled={!!addingId}
// //               onPress={() => setPlanCourse(null)}
// //               style={styles.planCancel}
// //             >
// //               <Text style={styles.planCancelText}>Cancel</Text>
// //             </TouchableOpacity>
// //           </View>
// //         </View>
// //       </Modal>

// //       {/* =====================================================
// //           MAIN CONTENT
// //       ===================================================== */}

// //       <View style={styles.content}>
// //         {!showCourses ? (
// //           <>
// //             <View style={styles.sectionHeader}>
// //               <View>
// //                 <Text style={styles.pageTitle}>My Courses</Text>

// //                 <Text style={styles.pageSubtitle}>
// //                   {myCourses.length}{" "}
// //                   {myCourses.length === 1 ? "course" : "courses"} currently
// //                   enrolled
// //                 </Text>
// //               </View>
// //             </View>

// //             {loading ? (
// //               <View style={styles.loadingState}>
// //                 <ActivityIndicator size="large" color={PRIMARY} />

// //                 <Text style={styles.loadingText}>
// //                   Loading your courses...
// //                 </Text>
// //               </View>
// //             ) : (
// //               <ScrollView
// //                 showsVerticalScrollIndicator={false}
// //                 contentContainerStyle={styles.scrollContent}
// //               >
// //                 {myCourses.length > 0 ? (
// //                   myCourses.map((course, index) => (
// //                     <TouchableOpacity
// //                       key={course.course_id || index}
// //                       style={styles.courseCard}
// //                       activeOpacity={0.75}
// //                       onPress={() => fetchCourseContent(course)}
// //                     >
// //                       <View style={styles.courseIconBox}>
// //                         <Icon
// //                           name="class"
// //                           size={22}
// //                           color={PRIMARY}
// //                         />
// //                       </View>

// //                       <View style={styles.courseInfo}>
// //                         <Text style={styles.courseTitle}>
// //                           {course.course_name}
// //                         </Text>

// //                         <View style={styles.activeTag}>
// //                           <View style={styles.activeDot} />

// //                           <Text style={styles.activeTagText}>
// //                             Enrolled
// //                           </Text>
// //                         </View>

// //                         <Text style={styles.tapContentText}>
// //                           {course.selected_plan_type === "Accelerated"
// //                             ? "Fast track"
// //                             : "Normal"}
// //                           : {course.selected_duration_weeks} weeks ·{" "}
// //                           {course.selected_classes_per_week} class(es)/week
// //                         </Text>

// //                         <Text style={styles.tapContentText}>
// //                           Tap to view course content
// //                         </Text>
// //                       </View>

// //                       <Icon
// //                         name="chevron-right"
// //                         size={24}
// //                         color="#94A3B8"
// //                       />
// //                     </TouchableOpacity>
// //                   ))
// //                 ) : (
// //                   <View style={styles.emptyCard}>
// //                     <View style={styles.emptyIconCircle}>
// //                       <Icon
// //                         name="menu-book"
// //                         size={36}
// //                         color="#94A3B8"
// //                       />
// //                     </View>

// //                     <Text style={styles.emptyTitle}>
// //                       No Courses Added Yet
// //                     </Text>

// //                     <Text style={styles.emptySubtitle}>
// //                       Tap the button below to browse available courses
// //                       and start learning.
// //                     </Text>
// //                   </View>
// //                 )}
// //               </ScrollView>
// //             )}

// //             <TouchableOpacity
// //               style={styles.floatingBtn}
// //               activeOpacity={0.85}
// //               onPress={openCourseCatalog}
// //             >
// //               <Icon name="add" size={28} color="#FFFFFF" />

// //               <Text style={styles.floatingBtnText}>
// //                 Add Course
// //               </Text>
// //             </TouchableOpacity>
// //           </>
// //         ) : (
// //           /* COURSE CATALOG */

// //           <View style={styles.catalogContainer}>
// //             <View style={styles.catalogHeader}>
// //               <View>
// //                 <Text style={styles.pageTitle}>Course Catalog</Text>

// //                 <Text style={styles.pageSubtitle}>
// //                   Search by course name or course code
// //                 </Text>
// //               </View>

// //               <TouchableOpacity
// //                 style={styles.closeButton}
// //                 activeOpacity={0.7}
// //                 onPress={() => {
// //                   setShowCourses(false);
// //                   setSearchQuery("");
// //                   setAvailableCourses([]);
// //                 }}
// //               >
// //                 <Icon name="close" size={20} color="#64748B" />
// //               </TouchableOpacity>
// //             </View>

// //             {/* SEARCH INPUT */}

// //             <View style={styles.searchBox}>
// //               <Icon
// //                 name="search"
// //                 size={20}
// //                 color="#94A3B8"
// //                 style={styles.searchIcon}
// //               />

// //               <TextInput
// //                 style={styles.searchInput}
// //                 placeholder="Search course name or code (e.g. OOP, CS201)"
// //                 placeholderTextColor="#94A3B8"
// //                 value={searchQuery}
// //                 onChangeText={setSearchQuery}
// //                 autoCorrect={false}
// //                 returnKeyType="search"
// //               />

// //               {searchQuery.length > 0 && (
// //                 <TouchableOpacity onPress={() => setSearchQuery("")}>
// //                   <Icon
// //                     name="cancel"
// //                     size={18}
// //                     color="#94A3B8"
// //                   />
// //                 </TouchableOpacity>
// //               )}
// //             </View>

// //             <Text style={styles.searchHint}>
// //               Search supports partial course names and course codes.
// //             </Text>

// //             {loading ? (
// //               <View style={styles.loadingState}>
// //                 <ActivityIndicator size="large" color={PRIMARY} />

// //                 <Text style={styles.loadingText}>
// //                   Searching courses...
// //                 </Text>
// //               </View>
// //             ) : (
// //               <ScrollView
// //                 showsVerticalScrollIndicator={false}
// //                 contentContainerStyle={styles.scrollContent}
// //                 keyboardShouldPersistTaps="handled"
// //               >
// //                 {availableCourses.length > 0 ? (
// //                   <>
// //                     <Text style={styles.resultCount}>
// //                       {availableCourses.length}{" "}
// //                       {availableCourses.length === 1
// //                         ? "course found"
// //                         : "courses found"}
// //                     </Text>

// //                     {availableCourses.map((course, index) => (
// //                       <View
// //                         key={course.course_id || index}
// //                         style={styles.availableCard}
// //                       >
// //                         <View style={styles.availableCardTop}>
// //                           <View style={styles.availableIconBox}>
// //                             <Icon
// //                               name="school"
// //                               size={22}
// //                               color="#0EA5E9"
// //                             />
// //                           </View>

// //                           <View style={styles.courseInfo}>
// //                             <Text style={styles.courseTitle}>
// //                               {course.course_name}
// //                             </Text>

// //                             <Text style={styles.availableSubtext}>
// //                               Course Content required after adding
// //                             </Text>
// //                           </View>

// //                           <TouchableOpacity
// //                             style={styles.addBtn}
// //                             activeOpacity={0.8}
// //                             disabled={addingId === course.course_id}
// //                             onPress={() => {
// //                               setChosenPlan(null);
// //                               setPlanCourse(course);
// //                             }}
// //                           >
// //                             {addingId === course.course_id ? (
// //                               <ActivityIndicator
// //                                 size="small"
// //                                 color="#FFFFFF"
// //                               />
// //                             ) : (
// //                               <>
// //                                 <Icon
// //                                   name="add"
// //                                   size={16}
// //                                   color="#FFFFFF"
// //                                 />

// //                                 <Text style={styles.addBtnText}>
// //                                   Add
// //                                 </Text>
// //                               </>
// //                             )}
// //                           </TouchableOpacity>
// //                         </View>

// //                         {renderCourseCodes(course)}
// //                       </View>
// //                     ))}
// //                   </>
// //                 ) : (
// //                   <View style={styles.emptyCard}>
// //                     <View style={styles.emptyIconCircle}>
// //                       <Icon
// //                         name="search-off"
// //                         size={36}
// //                         color="#94A3B8"
// //                       />
// //                     </View>

// //                     <Text style={styles.emptyTitle}>
// //                       No Courses Found
// //                     </Text>

// //                     <Text style={styles.emptySubtitle}>
// //                       {searchQuery.trim()
// //                         ? `No courses found for "${searchQuery}". Try another course name or code.`
// //                         : "There are no additional courses available at this time."}
// //                     </Text>
// //                   </View>
// //                 )}
// //               </ScrollView>
// //             )}
// //           </View>
// //         )}
// //       </View>

// //       {/* =====================================================
// //           UPLOAD COURSE CONTENT MODAL
// //       ===================================================== */}

// //       <Modal
// //         visible={showContentModal}
// //         animationType="slide"
// //         transparent
// //         onRequestClose={closeContentModal}
// //       >
// //         <View style={styles.modalOverlay}>
// //           <View style={styles.modalContainer}>
// //             <View style={styles.modalHeader}>
// //               <View style={styles.modalTitleArea}>
// //                 <Text style={styles.modalTitle}>
// //                   Course Content
// //                 </Text>

// //                 <Text style={styles.modalSubtitle}>
// //                   Upload async lesson plan
// //                 </Text>
// //               </View>

// //               <TouchableOpacity
// //                 style={styles.modalCloseButton}
// //                 disabled={uploadingContent}
// //                 onPress={closeContentModal}
// //               >
// //                 <Icon name="close" size={22} color="#64748B" />
// //               </TouchableOpacity>
// //             </View>

// //             <ScrollView
// //               showsVerticalScrollIndicator={false}
// //               contentContainerStyle={styles.modalScrollContent}
// //               keyboardShouldPersistTaps="handled"
// //             >
// //               <View style={styles.selectedCourseBox}>
// //                 <View style={styles.selectedCourseIcon}>
// //                   <Icon name="school" size={22} color={PRIMARY} />
// //                 </View>

// //                 <View style={styles.selectedCourseInfo}>
// //                   <Text style={styles.selectedCourseLabel}>
// //                     Selected Course
// //                   </Text>

// //                   <Text style={styles.selectedCourseName}>
// //                     {selectedCourse?.course_name}
// //                   </Text>
// //                 </View>
// //               </View>

// //               <View style={styles.requiredMessage}>
// //                 <Icon
// //                   name="info-outline"
// //                   size={20}
// //                   color="#0284C7"
// //                 />

// //                 <Text style={styles.requiredMessageText}>
// //                   Upload one or multiple course content files. The title
// //                   of each file will automatically be generated from its
// //                   filename.
// //                 </Text>
// //               </View>

// //               <Text style={styles.inputLabel}>
// //                 Description
// //               </Text>

// //               <TextInput
// //                 style={[
// //                   styles.textInput,
// //                   styles.descriptionInput,
// //                 ]}
// //                 placeholder="Enter a description for these files..."
// //                 placeholderTextColor="#94A3B8"
// //                 value={contentDescription}
// //                 onChangeText={setContentDescription}
// //                 multiline
// //                 numberOfLines={4}
// //                 textAlignVertical="top"
// //               />

// //               <Text style={styles.inputLabel}>
// //                 Course Content Files *
// //               </Text>

// //               <TouchableOpacity
// //                 style={styles.filePickerButton}
// //                 activeOpacity={0.8}
// //                 onPress={pickCourseContent}
// //                 disabled={uploadingContent}
// //               >
// //                 <View style={styles.fileIconBox}>
// //                   <Icon
// //                     name="cloud-upload"
// //                     size={24}
// //                     color={PRIMARY}
// //                   />
// //                 </View>

// //                 <View style={styles.filePickerInfo}>
// //                   <Text style={styles.filePickerTitle}>
// //                     Select Course Content
// //                   </Text>

// //                   <Text
// //                     style={styles.filePickerSubtitle}
// //                     numberOfLines={2}
// //                   >
// //                     {getFileName()}
// //                   </Text>
// //                 </View>

// //                 <Icon
// //                   name="attach-file"
// //                   size={22}
// //                   color="#64748B"
// //                 />
// //               </TouchableOpacity>

// //               {/* SELECTED FILES */}

// //               {selectedFiles.length > 0 && (
// //                 <View style={styles.selectedFilesContainer}>
// //                   <Text style={styles.selectedFilesHeading}>
// //                     Selected Files ({selectedFiles.length})
// //                   </Text>

// //                   {selectedFiles.map((file, index) => (
// //                     <View
// //                       key={`${file.name}_${index}`}
// //                       style={styles.selectedFileRow}
// //                     >
// //                       <Icon
// //                         name={getFileIcon(file.name)}
// //                         size={21}
// //                         color={PRIMARY}
// //                       />

// //                       <Text
// //                         style={styles.selectedFileName}
// //                         numberOfLines={2}
// //                       >
// //                         {file.name}
// //                       </Text>

// //                       <TouchableOpacity
// //                         disabled={uploadingContent}
// //                         onPress={() => removeSelectedFile(index)}
// //                       >
// //                         <Icon
// //                           name="close"
// //                           size={21}
// //                           color="#DC2626"
// //                         />
// //                       </TouchableOpacity>
// //                     </View>
// //                   ))}
// //                 </View>
// //               )}

// //               <Text style={styles.allowedFilesText}>
// //                 Allowed: PDF, DOC, DOCX, JPG, JPEG, PNG. Maximum total
// //                 upload size: 100 MB.
// //               </Text>

// //               <TouchableOpacity
// //                 style={[
// //                   styles.uploadButton,
// //                   uploadingContent && styles.disabledButton,
// //                 ]}
// //                 activeOpacity={0.85}
// //                 disabled={uploadingContent}
// //                 onPress={uploadCourseContent}
// //               >
// //                 {uploadingContent ? (
// //                   <>
// //                     <ActivityIndicator
// //                       size="small"
// //                       color="#FFFFFF"
// //                     />

// //                     <Text style={styles.uploadButtonText}>
// //                       Uploading...
// //                     </Text>
// //                   </>
// //                 ) : (
// //                   <>
// //                     <Icon
// //                       name="cloud-upload"
// //                       size={20}
// //                       color="#FFFFFF"
// //                     />

// //                     <Text style={styles.uploadButtonText}>
// //                       Upload Course Content
// //                     </Text>
// //                   </>
// //                 )}
// //               </TouchableOpacity>

// //               <TouchableOpacity
// //                 style={styles.cancelButton}
// //                 disabled={uploadingContent}
// //                 onPress={closeContentModal}
// //               >
// //                 <Text style={styles.cancelButtonText}>
// //                   Cancel
// //                 </Text>
// //               </TouchableOpacity>
// //             </ScrollView>
// //           </View>
// //         </View>
// //       </Modal>

// //       {/* =====================================================
// //           VIEW COURSE CONTENT MODAL
// //       ===================================================== */}

// //       <Modal
// //         visible={showCourseContentModal}
// //         animationType="slide"
// //         transparent
// //         onRequestClose={closeCourseContentModal}
// //       >
// //         <View style={styles.modalOverlay}>
// //           <View style={styles.contentModalContainer}>
// //             <View style={styles.modalHeader}>
// //               <View style={styles.modalTitleArea}>
// //                 <Text style={styles.modalTitle}>
// //                   Course Content
// //                 </Text>

// //                 <Text style={styles.modalSubtitle}>
// //                   {selectedContentCourse?.course_name}
// //                 </Text>
// //               </View>

// //               <TouchableOpacity
// //                 style={styles.modalCloseButton}
// //                 onPress={closeCourseContentModal}
// //                 disabled={
// //                   loadingCourseContent ||
// //                   !!deletingContentId ||
// //                   updatingContent
// //                 }
// //               >
// //                 <Icon name="close" size={22} color="#64748B" />
// //               </TouchableOpacity>
// //             </View>

// //             {loadingCourseContent ? (
// //               <View style={styles.contentLoading}>
// //                 <ActivityIndicator
// //                   size="large"
// //                   color={PRIMARY}
// //                 />

// //                 <Text style={styles.loadingText}>
// //                   Loading course content...
// //                 </Text>
// //               </View>
// //             ) : (
// //               <ScrollView
// //                 showsVerticalScrollIndicator={false}
// //                 contentContainerStyle={styles.contentList}
// //               >
// //                 {courseContent.length > 0 ? (
// //                   <>
// //                     <View style={styles.contentCountBox}>
// //                       <Icon
// //                         name="library-books"
// //                         size={20}
// //                         color={PRIMARY}
// //                       />

// //                       <Text style={styles.contentCountText}>
// //                         {courseContent.length}{" "}
// //                         {courseContent.length === 1
// //                           ? "content"
// //                           : "contents"}{" "}
// //                         uploaded
// //                       </Text>
// //                     </View>

// //                     {courseContent.map((item, index) => (
// //                       <View
// //                         key={item.content_id || index}
// //                         style={styles.contentCard}
// //                       >
// //                         <View style={styles.contentCardTop}>
// //                           <View style={styles.contentFileIcon}>
// //                             <Icon
// //                               name={getFileIcon(item.file_name)}
// //                               size={26}
// //                               color={PRIMARY}
// //                             />
// //                           </View>

// //                           <View style={styles.contentInfo}>
// //                             <Text style={styles.contentTitle}>
// //                               {item.title || "Untitled"}
// //                             </Text>

// //                             {item.description ? (
// //                               <Text style={styles.contentDescription}>
// //                                 {item.description}
// //                               </Text>
// //                             ) : null}

// //                             <View style={styles.fileNameRow}>
// //                               <Icon
// //                                 name="attach-file"
// //                                 size={14}
// //                                 color="#64748B"
// //                               />

// //                               <Text
// //                                 style={styles.contentFileName}
// //                                 numberOfLines={2}
// //                               >
// //                                 {item.file_name || "Course content file"}
// //                               </Text>
// //                             </View>

// //                             <View style={styles.dateRow}>
// //                               <Icon
// //                                 name="calendar-today"
// //                                 size={13}
// //                                 color="#94A3B8"
// //                               />

// //                               <Text style={styles.contentDate}>
// //                                 Uploaded: {formatDate(item.uploaded_date)}
// //                               </Text>
// //                             </View>
// //                           </View>
// //                         </View>

// //                         {/* OPEN FILE */}

// //                         <TouchableOpacity
// //                           style={styles.openFileButton}
// //                           activeOpacity={0.8}
// //                           onPress={() => openCourseContentFile(item)}
// //                         >
// //                           <Icon
// //                             name="open-in-new"
// //                             size={18}
// //                             color="#FFFFFF"
// //                           />

// //                           <Text style={styles.openFileText}>
// //                             Open File
// //                           </Text>
// //                         </TouchableOpacity>

// //                         {/* EDIT AND DELETE */}

// //                         <View style={styles.contentActions}>
// //                           <TouchableOpacity
// //                             style={styles.editContentButton}
// //                             disabled={
// //                               !!deletingContentId ||
// //                               updatingContent
// //                             }
// //                             onPress={() => openEditContent(item)}
// //                           >
// //                             <Icon
// //                               name="edit"
// //                               size={17}
// //                               color="#FFFFFF"
// //                             />

// //                             <Text style={styles.actionButtonText}>
// //                               Edit
// //                             </Text>
// //                           </TouchableOpacity>

// //                           <TouchableOpacity
// //                             style={styles.deleteContentButton}
// //                             disabled={
// //                               !!deletingContentId ||
// //                               updatingContent
// //                             }
// //                             onPress={() => deleteCourseContent(item)}
// //                           >
// //                             {deletingContentId === item.content_id ? (
// //                               <ActivityIndicator
// //                                 size="small"
// //                                 color="#FFFFFF"
// //                               />
// //                             ) : (
// //                               <>
// //                                 <Icon
// //                                   name="delete"
// //                                   size={17}
// //                                   color="#FFFFFF"
// //                                 />

// //                                 <Text style={styles.actionButtonText}>
// //                                   Delete
// //                                 </Text>
// //                               </>
// //                             )}
// //                           </TouchableOpacity>
// //                         </View>
// //                       </View>
// //                     ))}
// //                   </>
// //                 ) : (
// //                   <View style={styles.noContentBox}>
// //                     <View style={styles.noContentIcon}>
// //                       <Icon
// //                         name="folder-open"
// //                         size={40}
// //                         color="#94A3B8"
// //                       />
// //                     </View>

// //                     <Text style={styles.noContentTitle}>
// //                       No Course Content
// //                     </Text>

// //                     <Text style={styles.noContentText}>
// //                       No course content or async lesson plan has been
// //                       uploaded for this course yet.
// //                     </Text>
// //                   </View>
// //                 )}
// //               </ScrollView>
// //             )}

// //             <TouchableOpacity
// //               style={styles.contentCloseButton}
// //               onPress={closeCourseContentModal}
// //               disabled={
// //                 loadingCourseContent ||
// //                 !!deletingContentId ||
// //                 updatingContent
// //               }
// //             >
// //               <Text style={styles.contentCloseButtonText}>
// //                 Close
// //               </Text>
// //             </TouchableOpacity>
// //           </View>
// //         </View>
// //       </Modal>

// //       {/* =====================================================
// //           EDIT COURSE CONTENT MODAL
// //       ===================================================== */}

// //       <Modal
// //         visible={showEditModal}
// //         animationType="slide"
// //         transparent
// //         onRequestClose={closeEditModal}
// //       >
// //         <View style={styles.modalOverlay}>
// //           <View style={styles.modalContainer}>
// //             <View style={styles.modalHeader}>
// //               <View style={styles.modalTitleArea}>
// //                 <Text style={styles.modalTitle}>
// //                   Edit Course Content
// //                 </Text>

// //                 <Text style={styles.modalSubtitle}>
// //                   Update title, description or replace file
// //                 </Text>
// //               </View>

// //               <TouchableOpacity
// //                 style={styles.modalCloseButton}
// //                 disabled={updatingContent}
// //                 onPress={closeEditModal}
// //               >
// //                 <Icon name="close" size={22} color="#64748B" />
// //               </TouchableOpacity>
// //             </View>

// //             <ScrollView
// //               showsVerticalScrollIndicator={false}
// //               contentContainerStyle={styles.modalScrollContent}
// //               keyboardShouldPersistTaps="handled"
// //             >
// //               <Text style={styles.inputLabel}>
// //                 Content Title *
// //               </Text>

// //               <TextInput
// //                 style={styles.textInput}
// //                 placeholder="Enter content title"
// //                 placeholderTextColor="#94A3B8"
// //                 value={editTitle}
// //                 onChangeText={setEditTitle}
// //               />

// //               <Text style={styles.inputLabel}>
// //                 Description
// //               </Text>

// //               <TextInput
// //                 style={[
// //                   styles.textInput,
// //                   styles.descriptionInput,
// //                 ]}
// //                 placeholder="Enter description..."
// //                 placeholderTextColor="#94A3B8"
// //                 value={editDescription}
// //                 onChangeText={setEditDescription}
// //                 multiline
// //                 numberOfLines={4}
// //                 textAlignVertical="top"
// //               />

// //               <Text style={styles.inputLabel}>
// //                 Current File
// //               </Text>

// //               <View style={styles.currentFileBox}>
// //                 <Icon
// //                   name={getFileIcon(editingContent?.file_name)}
// //                   size={23}
// //                   color={PRIMARY}
// //                 />

// //                 <Text
// //                   style={styles.currentFileName}
// //                   numberOfLines={2}
// //                 >
// //                   {editingContent?.file_name || "No file"}
// //                 </Text>
// //               </View>

// //               <Text style={styles.inputLabel}>
// //                 Replace File (Optional)
// //               </Text>

// //               <TouchableOpacity
// //                 style={styles.filePickerButton}
// //                 onPress={pickReplacementFile}
// //                 disabled={updatingContent}
// //               >
// //                 <View style={styles.fileIconBox}>
// //                   <Icon
// //                     name="attach-file"
// //                     size={24}
// //                     color={PRIMARY}
// //                   />
// //                 </View>

// //                 <View style={styles.filePickerInfo}>
// //                   <Text style={styles.filePickerTitle}>
// //                     {editFile ? "Replacement Selected" : "Select New File"}
// //                   </Text>

// //                   <Text
// //                     style={styles.filePickerSubtitle}
// //                     numberOfLines={2}
// //                   >
// //                     {editFile?.name || "Keep current file"}
// //                   </Text>
// //                 </View>

// //                 <Icon
// //                   name="chevron-right"
// //                   size={22}
// //                   color="#64748B"
// //                 />
// //               </TouchableOpacity>

// //               {editFile ? (
// //                 <TouchableOpacity
// //                   style={styles.removeReplacementButton}
// //                   onPress={() => setEditFile(null)}
// //                   disabled={updatingContent}
// //                 >
// //                   <Icon
// //                     name="close"
// //                     size={16}
// //                     color="#DC2626"
// //                   />

// //                   <Text style={styles.removeReplacementText}>
// //                     Remove replacement selection
// //                   </Text>
// //                 </TouchableOpacity>
// //               ) : null}

// //               <Text style={styles.allowedFilesText}>
// //                 Allowed: PDF, DOC, DOCX, JPG, JPEG, PNG. Maximum file
// //                 size: 100 MB.
// //               </Text>

// //               <TouchableOpacity
// //                 style={[
// //                   styles.uploadButton,
// //                   updatingContent && styles.disabledButton,
// //                 ]}
// //                 disabled={updatingContent}
// //                 onPress={updateCourseContent}
// //               >
// //                 {updatingContent ? (
// //                   <>
// //                     <ActivityIndicator
// //                       size="small"
// //                       color="#FFFFFF"
// //                     />

// //                     <Text style={styles.uploadButtonText}>
// //                       Updating...
// //                     </Text>
// //                   </>
// //                 ) : (
// //                   <>
// //                     <Icon
// //                       name="save"
// //                       size={20}
// //                       color="#FFFFFF"
// //                     />

// //                     <Text style={styles.uploadButtonText}>
// //                       Save Changes
// //                     </Text>
// //                   </>
// //                 )}
// //               </TouchableOpacity>

// //               <TouchableOpacity
// //                 style={styles.cancelButton}
// //                 onPress={closeEditModal}
// //                 disabled={updatingContent}
// //               >
// //                 <Text style={styles.cancelButtonText}>
// //                   Cancel
// //                 </Text>
// //               </TouchableOpacity>
// //             </ScrollView>
// //           </View>
// //         </View>
// //       </Modal>

// //       {/* =====================================================
// //           BOTTOM NAVIGATION
// //       ===================================================== */}

// //       <View style={styles.bottomNav}>
// //         <TouchableOpacity
// //           style={styles.navItem}
// //           activeOpacity={0.7}
// //           onPress={() => navigation.navigate("StudentHome")}
// //         >
// //           <Icon
// //             name="calendar-today"
// //             size={22}
// //             color="#94A3B8"
// //           />

// //           <Text style={styles.navText}>Schedule</Text>
// //         </TouchableOpacity>

// //         <TouchableOpacity
// //           style={styles.navItem}
// //           activeOpacity={0.7}
// //         >
// //           <View style={styles.activeNavIndicator}>
// //             <Icon
// //               name="library-add"
// //               size={22}
// //               color={PRIMARY}
// //             />

// //             <Text style={styles.navTextActive}>
// //               Add Courses
// //             </Text>
// //           </View>
// //         </TouchableOpacity>

// //         <TouchableOpacity
// //           style={styles.navItem}
// //           activeOpacity={0.7}
// //           onPress={() => navigation.navigate("StudentCourses")}
// //         >
// //           <Icon
// //             name="menu-book"
// //             size={22}
// //             color="#94A3B8"
// //           />

// //           <Text style={styles.navText}>Courses</Text>
// //         </TouchableOpacity>

// //         <TouchableOpacity
// //           style={styles.navItem}
// //           activeOpacity={0.7}
// //           onPress={() => navigation.navigate("StudentAllClasses")}
// //         >
// //           <Icon
// //             name="school"
// //             size={22}
// //             color="#94A3B8"
// //           />

// //           <Text style={styles.navText}>Classes</Text>
// //         </TouchableOpacity>
// //       </View>
// //     </SafeAreaView>
// //   );
// // };

// // export default StudentAddCourses;

// // // =====================================================
// // // STYLES
// // // =====================================================

// // const styles = StyleSheet.create({
// //   container: {
// //     flex: 1,
// //     backgroundColor: "#F8FAFC",
// //   },

// //   header: {
// //     height: 60,
// //     backgroundColor: "#FFFFFF",
// //     flexDirection: "row",
// //     alignItems: "center",
// //     justifyContent: "space-between",
// //     paddingHorizontal: 16,
// //     borderBottomWidth: 1,
// //     borderBottomColor: "#F1F5F9",
// //   },

// //   iconButton: {
// //     width: 40,
// //     height: 40,
// //     borderRadius: 10,
// //     backgroundColor: "#F8FAFC",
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
// //     resizeMode: "contain",
// //     marginRight: 8,
// //   },

// //   logoText: {
// //     fontSize: 16,
// //     fontWeight: "700",
// //     color: PRIMARY,
// //     letterSpacing: -0.3,
// //   },

// //   content: {
// //     flex: 1,
// //     paddingHorizontal: 20,
// //     paddingTop: 20,
// //   },

// //   sectionHeader: {
// //     flexDirection: "row",
// //     justifyContent: "space-between",
// //     alignItems: "center",
// //     marginBottom: 16,
// //   },

// //   pageTitle: {
// //     fontSize: 22,
// //     fontWeight: "800",
// //     color: "#0F172A",
// //     letterSpacing: -0.5,
// //   },

// //   pageSubtitle: {
// //     fontSize: 13,
// //     color: "#64748B",
// //     marginTop: 2,
// //   },

// //   scrollContent: {
// //     paddingBottom: 120,
// //   },

// //   loadingState: {
// //     flex: 1,
// //     justifyContent: "center",
// //     alignItems: "center",
// //     marginTop: 60,
// //   },

// //   loadingText: {
// //     marginTop: 12,
// //     fontSize: 14,
// //     color: "#64748B",
// //     fontWeight: "500",
// //   },

// //   courseCard: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     backgroundColor: "#FFFFFF",
// //     borderRadius: 14,
// //     padding: 16,
// //     marginBottom: 12,
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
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

// //   courseIconBox: {
// //     width: 44,
// //     height: 44,
// //     borderRadius: 12,
// //     backgroundColor: "#EEF2FF",
// //     justifyContent: "center",
// //     alignItems: "center",
// //     marginRight: 14,
// //   },

// //   courseInfo: {
// //     flex: 1,
// //   },

// //   courseTitle: {
// //     fontSize: 15,
// //     fontWeight: "700",
// //     color: "#1E293B",
// //   },

// //   activeTag: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     marginTop: 4,
// //   },

// //   activeDot: {
// //     width: 6,
// //     height: 6,
// //     borderRadius: 3,
// //     backgroundColor: "#10B981",
// //     marginRight: 6,
// //   },

// //   activeTagText: {
// //     fontSize: 12,
// //     fontWeight: "600",
// //     color: "#10B981",
// //   },

// //   tapContentText: {
// //     fontSize: 11,
// //     color: "#64748B",
// //     marginTop: 5,
// //   },

// //   catalogContainer: {
// //     flex: 1,
// //   },

// //   catalogHeader: {
// //     flexDirection: "row",
// //     justifyContent: "space-between",
// //     alignItems: "flex-start",
// //     marginBottom: 16,
// //   },

// //   closeButton: {
// //     width: 36,
// //     height: 36,
// //     borderRadius: 18,
// //     backgroundColor: "#E2E8F0",
// //     justifyContent: "center",
// //     alignItems: "center",
// //   },

// //   searchBox: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     backgroundColor: "#FFFFFF",
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //     borderRadius: 12,
// //     paddingHorizontal: 12,
// //     height: 48,
// //     marginBottom: 5,
// //   },

// //   searchIcon: {
// //     marginRight: 8,
// //   },

// //   searchInput: {
// //     flex: 1,
// //     fontSize: 14,
// //     color: "#0F172A",
// //   },

// //   searchHint: {
// //     color: "#94A3B8",
// //     fontSize: 11,
// //     marginBottom: 12,
// //   },

// //   resultCount: {
// //     fontSize: 12,
// //     fontWeight: "700",
// //     color: "#64748B",
// //     marginBottom: 10,
// //   },

// //   availableCard: {
// //     backgroundColor: "#FFFFFF",
// //     borderRadius: 14,
// //     padding: 14,
// //     marginBottom: 12,
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //   },

// //   availableCardTop: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //   },

// //   availableIconBox: {
// //     width: 42,
// //     height: 42,
// //     borderRadius: 12,
// //     backgroundColor: "#F0F9FF",
// //     justifyContent: "center",
// //     alignItems: "center",
// //     marginRight: 12,
// //   },

// //   availableSubtext: {
// //     fontSize: 12,
// //     color: "#64748B",
// //     marginTop: 3,
// //   },

// //   addBtn: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     backgroundColor: PRIMARY,
// //     paddingHorizontal: 14,
// //     paddingVertical: 8,
// //     borderRadius: 8,
// //     minWidth: 70,
// //     justifyContent: "center",
// //   },

// //   addBtnText: {
// //     color: "#FFFFFF",
// //     fontSize: 13,
// //     fontWeight: "700",
// //     marginLeft: 2,
// //   },

// //   codesContainer: {
// //     marginTop: 12,
// //     borderTopWidth: 1,
// //     borderTopColor: "#F1F5F9",
// //     paddingTop: 10,
// //   },

// //   codeBox: {
// //     backgroundColor: "#F8FAFC",
// //     borderRadius: 9,
// //     padding: 10,
// //     marginBottom: 7,
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //   },

// //   codeHeader: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //   },

// //   courseCodeText: {
// //     fontSize: 13,
// //     fontWeight: "800",
// //     color: PRIMARY,
// //     marginLeft: 6,
// //   },

// //   codeDetail: {
// //     fontSize: 11,
// //     color: "#64748B",
// //     marginTop: 4,
// //   },

// //   codeDescription: {
// //     fontSize: 11,
// //     color: "#64748B",
// //     marginTop: 5,
// //     lineHeight: 16,
// //   },

// //   noCodesText: {
// //     fontSize: 11,
// //     color: "#94A3B8",
// //     marginTop: 10,
// //   },

// //   emptyCard: {
// //     alignItems: "center",
// //     justifyContent: "center",
// //     paddingVertical: 48,
// //     paddingHorizontal: 24,
// //     backgroundColor: "#FFFFFF",
// //     borderRadius: 16,
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //     marginTop: 10,
// //   },

// //   emptyIconCircle: {
// //     width: 64,
// //     height: 64,
// //     borderRadius: 32,
// //     backgroundColor: "#F1F5F9",
// //     justifyContent: "center",
// //     alignItems: "center",
// //     marginBottom: 14,
// //   },

// //   emptyTitle: {
// //     fontSize: 16,
// //     fontWeight: "700",
// //     color: "#1E293B",
// //   },

// //   emptySubtitle: {
// //     fontSize: 13,
// //     color: "#64748B",
// //     textAlign: "center",
// //     marginTop: 6,
// //     lineHeight: 18,
// //   },

// //   floatingBtn: {
// //     position: "absolute",
// //     right: 20,
// //     bottom: 80,
// //     flexDirection: "row",
// //     alignItems: "center",
// //     backgroundColor: PRIMARY,
// //     paddingHorizontal: 20,
// //     paddingVertical: 14,
// //     borderRadius: 30,
// //     ...Platform.select({
// //       ios: {
// //         shadowColor: PRIMARY,
// //         shadowOffset: { width: 0, height: 6 },
// //         shadowOpacity: 0.35,
// //         shadowRadius: 10,
// //       },
// //       android: {
// //         elevation: 8,
// //       },
// //     }),
// //   },

// //   floatingBtnText: {
// //     color: "#FFFFFF",
// //     fontWeight: "700",
// //     fontSize: 14,
// //     marginLeft: 6,
// //   },

// //   // COURSE PLAN MODAL

// //   planOverlay: {
// //     flex: 1,
// //     backgroundColor: "rgba(0,0,0,0.5)",
// //     justifyContent: "center",
// //     padding: 22,
// //   },

// //   planContainer: {
// //     backgroundColor: "#FFFFFF",
// //     borderRadius: 16,
// //     padding: 20,
// //   },

// //   planHeading: {
// //     fontSize: 20,
// //     fontWeight: "700",
// //     color: "#1E293B",
// //   },

// //   planSubtitle: {
// //     color: "#64748B",
// //     marginTop: 5,
// //     marginBottom: 14,
// //   },

// //   planOption: {
// //     borderWidth: 2,
// //     borderColor: "#E2E8F0",
// //     borderRadius: 10,
// //     padding: 12,
// //     marginBottom: 9,
// //   },

// //   selectedPlanOption: {
// //     borderColor: PRIMARY,
// //     backgroundColor: "#F0FDFA",
// //   },

// //   planOptionTitle: {
// //     color: "#1E293B",
// //     fontWeight: "700",
// //   },

// //   planOptionDescription: {
// //     color: "#475569",
// //     marginTop: 3,
// //   },

// //   planNote: {
// //     color: "#64748B",
// //     fontSize: 12,
// //     marginBottom: 12,
// //   },

// //   enrollButton: {
// //     backgroundColor: PRIMARY,
// //     borderRadius: 10,
// //     padding: 13,
// //     alignItems: "center",
// //   },

// //   enrollButtonText: {
// //     color: "#FFFFFF",
// //     fontWeight: "700",
// //   },

// //   planCancel: {
// //     padding: 12,
// //     alignItems: "center",
// //   },

// //   planCancelText: {
// //     color: "#64748B",
// //   },

// //   // MODALS

// //   modalOverlay: {
// //     flex: 1,
// //     backgroundColor: "rgba(15, 23, 42, 0.55)",
// //     justifyContent: "flex-end",
// //   },

// //   modalContainer: {
// //     backgroundColor: "#FFFFFF",
// //     borderTopLeftRadius: 24,
// //     borderTopRightRadius: 24,
// //     maxHeight: "92%",
// //     paddingTop: 8,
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

// //   modalTitleArea: {
// //     flex: 1,
// //   },

// //   modalTitle: {
// //     fontSize: 20,
// //     fontWeight: "800",
// //     color: "#0F172A",
// //   },

// //   modalSubtitle: {
// //     fontSize: 13,
// //     color: "#64748B",
// //     marginTop: 3,
// //   },

// //   modalCloseButton: {
// //     width: 38,
// //     height: 38,
// //     borderRadius: 19,
// //     backgroundColor: "#F1F5F9",
// //     justifyContent: "center",
// //     alignItems: "center",
// //   },

// //   modalScrollContent: {
// //     padding: 20,
// //     paddingBottom: 40,
// //   },

// //   selectedCourseBox: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     backgroundColor: "#F8FAFC",
// //     borderRadius: 14,
// //     padding: 14,
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //     marginBottom: 14,
// //   },

// //   selectedCourseIcon: {
// //     width: 44,
// //     height: 44,
// //     borderRadius: 12,
// //     backgroundColor: "#EEF2FF",
// //     justifyContent: "center",
// //     alignItems: "center",
// //     marginRight: 12,
// //   },

// //   selectedCourseInfo: {
// //     flex: 1,
// //   },

// //   selectedCourseLabel: {
// //     fontSize: 11,
// //     color: "#64748B",
// //     fontWeight: "600",
// //     marginBottom: 3,
// //   },

// //   selectedCourseName: {
// //     fontSize: 16,
// //     color: "#0F172A",
// //     fontWeight: "800",
// //   },

// //   requiredMessage: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     backgroundColor: "#F0F9FF",
// //     borderWidth: 1,
// //     borderColor: "#BAE6FD",
// //     borderRadius: 12,
// //     padding: 12,
// //     marginBottom: 18,
// //   },

// //   requiredMessageText: {
// //     flex: 1,
// //     fontSize: 12,
// //     color: "#0369A1",
// //     marginLeft: 8,
// //     lineHeight: 18,
// //     fontWeight: "500",
// //   },

// //   inputLabel: {
// //     fontSize: 13,
// //     fontWeight: "700",
// //     color: "#334155",
// //     marginBottom: 7,
// //     marginTop: 4,
// //   },

// //   textInput: {
// //     minHeight: 48,
// //     borderWidth: 1,
// //     borderColor: "#CBD5E1",
// //     borderRadius: 10,
// //     paddingHorizontal: 14,
// //     fontSize: 14,
// //     color: "#0F172A",
// //     backgroundColor: "#FFFFFF",
// //     marginBottom: 14,
// //   },

// //   descriptionInput: {
// //     height: 100,
// //     paddingTop: 12,
// //     textAlignVertical: "top",
// //   },

// //   filePickerButton: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     backgroundColor: "#F8FAFC",
// //     borderWidth: 1,
// //     borderColor: "#CBD5E1",
// //     borderStyle: "dashed",
// //     borderRadius: 12,
// //     padding: 12,
// //     minHeight: 70,
// //   },

// //   fileIconBox: {
// //     width: 44,
// //     height: 44,
// //     borderRadius: 10,
// //     backgroundColor: "#EEF2FF",
// //     justifyContent: "center",
// //     alignItems: "center",
// //     marginRight: 12,
// //   },

// //   filePickerInfo: {
// //     flex: 1,
// //   },

// //   filePickerTitle: {
// //     fontSize: 14,
// //     fontWeight: "700",
// //     color: "#1E293B",
// //   },

// //   filePickerSubtitle: {
// //     fontSize: 12,
// //     color: "#64748B",
// //     marginTop: 3,
// //   },

// //   selectedFilesContainer: {
// //     marginTop: 14,
// //     padding: 12,
// //     backgroundColor: "#F8FAFC",
// //     borderRadius: 12,
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //   },

// //   selectedFilesHeading: {
// //     fontSize: 13,
// //     fontWeight: "700",
// //     color: "#334155",
// //     marginBottom: 8,
// //   },

// //   selectedFileRow: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     paddingVertical: 9,
// //     borderBottomWidth: 1,
// //     borderBottomColor: "#E2E8F0",
// //   },

// //   selectedFileName: {
// //     flex: 1,
// //     fontSize: 12,
// //     color: "#475569",
// //     marginHorizontal: 9,
// //   },

// //   allowedFilesText: {
// //     fontSize: 11,
// //     color: "#94A3B8",
// //     marginTop: 7,
// //     marginBottom: 20,
// //     lineHeight: 17,
// //   },

// //   uploadButton: {
// //     height: 50,
// //     borderRadius: 12,
// //     backgroundColor: PRIMARY,
// //     flexDirection: "row",
// //     justifyContent: "center",
// //     alignItems: "center",
// //   },

// //   disabledButton: {
// //     opacity: 0.7,
// //   },

// //   uploadButtonText: {
// //     color: "#FFFFFF",
// //     fontSize: 14,
// //     fontWeight: "800",
// //     marginLeft: 8,
// //   },

// //   cancelButton: {
// //     height: 48,
// //     justifyContent: "center",
// //     alignItems: "center",
// //     marginTop: 8,
// //   },

// //   cancelButtonText: {
// //     fontSize: 14,
// //     fontWeight: "700",
// //     color: "#64748B",
// //   },

// //   // VIEW CONTENT MODAL

// //   contentModalContainer: {
// //     backgroundColor: "#FFFFFF",
// //     borderTopLeftRadius: 24,
// //     borderTopRightRadius: 24,
// //     maxHeight: "90%",
// //     minHeight: "55%",
// //   },

// //   contentLoading: {
// //     flex: 1,
// //     justifyContent: "center",
// //     alignItems: "center",
// //     minHeight: 300,
// //   },

// //   contentList: {
// //     padding: 20,
// //     paddingBottom: 100,
// //   },

// //   contentCountBox: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     backgroundColor: "#EEF2FF",
// //     borderRadius: 12,
// //     paddingHorizontal: 14,
// //     paddingVertical: 11,
// //     marginBottom: 14,
// //   },

// //   contentCountText: {
// //     fontSize: 13,
// //     fontWeight: "700",
// //     color: PRIMARY,
// //     marginLeft: 8,
// //   },

// //   contentCard: {
// //     backgroundColor: "#FFFFFF",
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //     borderRadius: 16,
// //     padding: 14,
// //     marginBottom: 12,
// //   },

// //   contentCardTop: {
// //     flexDirection: "row",
// //     alignItems: "flex-start",
// //   },

// //   contentFileIcon: {
// //     width: 48,
// //     height: 48,
// //     borderRadius: 12,
// //     backgroundColor: "#EEF2FF",
// //     justifyContent: "center",
// //     alignItems: "center",
// //     marginRight: 12,
// //   },

// //   contentInfo: {
// //     flex: 1,
// //   },

// //   contentTitle: {
// //     fontSize: 16,
// //     fontWeight: "800",
// //     color: "#0F172A",
// //     marginBottom: 6,
// //   },

// //   contentDescription: {
// //     fontSize: 13,
// //     color: "#64748B",
// //     lineHeight: 19,
// //     marginBottom: 9,
// //   },

// //   fileNameRow: {
// //     flexDirection: "row",
// //     alignItems: "flex-start",
// //     marginTop: 3,
// //   },

// //   contentFileName: {
// //     flex: 1,
// //     fontSize: 12,
// //     color: "#475569",
// //     marginLeft: 5,
// //   },

// //   dateRow: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     marginTop: 7,
// //   },

// //   contentDate: {
// //     fontSize: 11,
// //     color: "#94A3B8",
// //     marginLeft: 5,
// //   },

// //   openFileButton: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     justifyContent: "center",
// //     backgroundColor: PRIMARY,
// //     borderRadius: 10,
// //     paddingVertical: 11,
// //     marginTop: 12,
// //   },

// //   openFileText: {
// //     color: "#FFFFFF",
// //     fontSize: 13,
// //     fontWeight: "800",
// //     marginLeft: 6,
// //   },

// //   contentActions: {
// //     flexDirection: "row",
// //     gap: 10,
// //     marginTop: 10,
// //   },

// //   editContentButton: {
// //     flex: 1,
// //     flexDirection: "row",
// //     justifyContent: "center",
// //     alignItems: "center",
// //     backgroundColor: "#0284C7",
// //     borderRadius: 10,
// //     paddingVertical: 11,
// //   },

// //   deleteContentButton: {
// //     flex: 1,
// //     flexDirection: "row",
// //     justifyContent: "center",
// //     alignItems: "center",
// //     backgroundColor: "#DC2626",
// //     borderRadius: 10,
// //     paddingVertical: 11,
// //   },

// //   actionButtonText: {
// //     color: "#FFFFFF",
// //     fontSize: 13,
// //     fontWeight: "800",
// //     marginLeft: 6,
// //   },

// //   noContentBox: {
// //     alignItems: "center",
// //     justifyContent: "center",
// //     paddingHorizontal: 25,
// //     paddingVertical: 55,
// //   },

// //   noContentIcon: {
// //     width: 76,
// //     height: 76,
// //     borderRadius: 38,
// //     backgroundColor: "#F1F5F9",
// //     justifyContent: "center",
// //     alignItems: "center",
// //     marginBottom: 16,
// //   },

// //   noContentTitle: {
// //     fontSize: 18,
// //     fontWeight: "800",
// //     color: "#1E293B",
// //   },

// //   noContentText: {
// //     fontSize: 13,
// //     color: "#64748B",
// //     textAlign: "center",
// //     lineHeight: 19,
// //     marginTop: 7,
// //   },

// //   contentCloseButton: {
// //     position: "absolute",
// //     bottom: 15,
// //     left: 20,
// //     right: 20,
// //     height: 48,
// //     borderRadius: 12,
// //     backgroundColor: "#F1F5F9",
// //     justifyContent: "center",
// //     alignItems: "center",
// //   },

// //   contentCloseButtonText: {
// //     fontSize: 14,
// //     fontWeight: "800",
// //     color: "#475569",
// //   },

// //   // EDIT MODAL

// //   currentFileBox: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     backgroundColor: "#F8FAFC",
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //     borderRadius: 10,
// //     padding: 12,
// //     marginBottom: 15,
// //   },

// //   currentFileName: {
// //     flex: 1,
// //     fontSize: 13,
// //     color: "#475569",
// //     marginLeft: 10,
// //   },

// //   removeReplacementButton: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     alignSelf: "flex-start",
// //     marginTop: 10,
// //     paddingVertical: 5,
// //   },

// //   removeReplacementText: {
// //     color: "#DC2626",
// //     fontSize: 12,
// //     fontWeight: "600",
// //     marginLeft: 5,
// //   },

// //   // BOTTOM NAVIGATION

// //   bottomNav: {
// //     flexDirection: "row",
// //     justifyContent: "space-around",
// //     alignItems: "center",
// //     height: 64,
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
// //     alignItems: "center",
// //     justifyContent: "center",
// //   },

// //   activeNavIndicator: {
// //     alignItems: "center",
// //   },

// //   navText: {
// //     fontSize: 11,
// //     color: "#94A3B8",
// //     fontWeight: "500",
// //     marginTop: 3,
// //   },

// //   navTextActive: {
// //     fontSize: 11,
// //     color: PRIMARY,
// //     fontWeight: "700",
// //     marginTop: 3,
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
// // //   TextInput,
// // //   StatusBar,
// // //   Platform,
// // //   ActivityIndicator,
// // //   Modal,
// // //   Linking,
// // // } from "react-native";

// // // import Icon from "react-native-vector-icons/MaterialIcons";
// // // import AsyncStorage from "@react-native-async-storage/async-storage";
// // // import ReactNativeBlobUtil from "react-native-blob-util";

// // // import {
// // //   pick,
// // //   types,
// // //   keepLocalCopy,
// // //   isErrorWithCode,
// // //   errorCodes,
// // // } from "@react-native-documents/picker";

// // // import colors from "../utils/colors";
// // // import { BASE_URL } from "../../config/api";

// // // const PRIMARY = colors.primary || "#1E8E7E";

// // // const StudentAddCourses = ({ navigation }) => {
// // //   // =====================================================
// // //   // COURSES
// // //   // =====================================================

// // //   const [myCourses, setMyCourses] = useState([]);
// // //   const [availableCourses, setAvailableCourses] = useState([]);

// // //   const [showCourses, setShowCourses] = useState(false);
// // //   const [searchQuery, setSearchQuery] = useState("");

// // //   const [loading, setLoading] = useState(false);
// // //   const [addingId, setAddingId] = useState(null);
// // //   const [planCourse, setPlanCourse] = useState(null);
// // //   const [chosenPlan, setChosenPlan] = useState(null);
// // //   const coursePlans = [
// // //     { key: "normal", title: "Normal", description: "16 weeks · 1 class per week" },
// // //     { key: "fast8", title: "Fast track", description: "8 weeks · 2 classes per week" },
// // //     { key: "fast4", title: "Fast track", description: "4 weeks · 4 classes per week" },
// // //   ];

// // //   // =====================================================
// // //   // UPLOAD COURSE CONTENT
// // //   // =====================================================

// // //   const [showContentModal, setShowContentModal] = useState(false);
// // //   const [selectedCourse, setSelectedCourse] = useState(null);

// // //   const [contentTitle, setContentTitle] = useState("");
// // //   const [contentDescription, setContentDescription] = useState("");
// // //   const [selectedFile, setSelectedFile] = useState(null);
// // //   const [uploadingContent, setUploadingContent] = useState(false);

// // //   // =====================================================
// // //   // VIEW COURSE CONTENT
// // //   // =====================================================

// // //   const [showCourseContentModal, setShowCourseContentModal] =
// // //     useState(false);

// // //   const [courseContent, setCourseContent] = useState([]);
// // //   const [selectedContentCourse, setSelectedContentCourse] = useState(null);
// // //   const [loadingCourseContent, setLoadingCourseContent] = useState(false);

// // //   // =====================================================
// // //   // INITIAL LOAD
// // //   // =====================================================

// // //   useEffect(() => {
// // //     fetchMyCourses();
// // //   }, []);

// // //   // =====================================================
// // //   // FETCH MY COURSES
// // //   // =====================================================

// // //   const fetchMyCourses = async () => {
// // //     try {
// // //       setLoading(true);

// // //       const token = await AsyncStorage.getItem("token");

// // //       if (!token) {
// // //         Alert.alert("Login Required", "Your login session has expired.");
// // //         return;
// // //       }

// // //       const res = await fetch(
// // //         `${BASE_URL}/Student/my-courses-for-student-add-courses`,
// // //         {
// // //           method: "GET",
// // //           headers: {
// // //             Authorization: `Bearer ${token}`,
// // //             Accept: "application/json",
// // //           },
// // //         }
// // //       );

// // //       const data = await res.json();

// // //       console.log("MY COURSES RESPONSE:", data);

// // //       if (res.ok) {
// // //         const courses = Array.isArray(data)
// // //           ? data
// // //           : Array.isArray(data?.data)
// // //           ? data.data
// // //           : [];

// // //         setMyCourses(courses);
// // //       } else {
// // //         Alert.alert(
// // //           "Error",
// // //           data?.message || "Unable to fetch your courses."
// // //         );
// // //       }
// // //     } catch (error) {
// // //       console.log("FETCH MY COURSES ERROR:", error);
// // //       Alert.alert("Network Error", "Unable to connect to server.");
// // //     } finally {
// // //       setLoading(false);
// // //     }
// // //   };

// // //   // =====================================================
// // //   // OPEN COURSE CATALOG
// // //   // =====================================================

// // //   const openCourseCatalog = () => {
// // //     setSearchQuery("");
// // //     setAvailableCourses([]);
// // //     setShowCourses(true);
// // //   };

// // //   // =====================================================
// // //   // FETCH COURSES FROM BACKEND
// // //   // Backend:
// // //   // GET /Student/all-courses?search=courseNameOrCode
// // //   // =====================================================

// // //   const fetchAllCourses = async (search = "") => {
// // //     try {
// // //       setLoading(true);

// // //       const token = await AsyncStorage.getItem("token");

// // //       if (!token) {
// // //         Alert.alert("Login Required", "Your login session has expired.");
// // //         setShowCourses(false);
// // //         return;
// // //       }

// // //       const trimmedSearch = search.trim();

// // //       const url = trimmedSearch
// // //         ? `${BASE_URL}/Student/all-courses?search=${encodeURIComponent(
// // //             trimmedSearch
// // //           )}`
// // //         : `${BASE_URL}/Student/all-courses`;

// // //       console.log("FETCH ALL COURSES URL:", url);

// // //       const res = await fetch(url, {
// // //         method: "GET",
// // //         headers: {
// // //           Authorization: `Bearer ${token}`,
// // //           Accept: "application/json",
// // //         },
// // //       });

// // //       const responseData = await res.json();

// // //       console.log("ALL COURSES RESPONSE:", responseData);

// // //       if (res.ok && responseData?.success !== false) {
// // //         // New backend response:
// // //         // {
// // //         //   success: true,
// // //         //   message: "...",
// // //         //   total: 2,
// // //         //   data: [...]
// // //         // }

// // //         const courses = Array.isArray(responseData?.data)
// // //           ? responseData.data
// // //           : Array.isArray(responseData)
// // //           ? responseData
// // //           : [];

// // //         setAvailableCourses(courses);
// // //       } else {
// // //         setAvailableCourses([]);

// // //         Alert.alert(
// // //           "Error",
// // //           responseData?.message || "Unable to load courses."
// // //         );
// // //       }
// // //     } catch (error) {
// // //       console.log("FETCH ALL COURSES ERROR:", error);

// // //       setAvailableCourses([]);

// // //       Alert.alert("Network Error", "Unable to connect to server.");
// // //     } finally {
// // //       setLoading(false);
// // //     }
// // //   };

// // //   // =====================================================
// // //   // SERVER SEARCH WITH DEBOUNCE
// // //   // Search by course name OR course code
// // //   // =====================================================

// // //   useEffect(() => {
// // //     if (!showCourses) {
// // //       return;
// // //     }

// // //     const timer = setTimeout(() => {
// // //       fetchAllCourses(searchQuery);
// // //     }, 400);

// // //     return () => clearTimeout(timer);
// // //   }, [searchQuery, showCourses]);

// // //   // =====================================================
// // //   // COURSE CODES DISPLAY
// // //   // =====================================================

// // //   const getCourseCodes = (course) => {
// // //     if (!Array.isArray(course?.course_codes)) {
// // //       return [];
// // //     }

// // //     return course.course_codes;
// // //   };

// // //   // =====================================================
// // //   // FETCH COURSE CONTENT
// // //   // =====================================================

// // //   const fetchCourseContent = async (course) => {
// // //     if (!course?.course_id) {
// // //       Alert.alert("Error", "Course information is missing.");
// // //       return;
// // //     }

// // //     setSelectedContentCourse(course);
// // //     setCourseContent([]);
// // //     setShowCourseContentModal(true);
// // //     setLoadingCourseContent(true);

// // //     try {
// // //       const token = await AsyncStorage.getItem("token");

// // //       if (!token) {
// // //         Alert.alert("Login Required", "Your login session has expired.");
// // //         setShowCourseContentModal(false);
// // //         return;
// // //       }

// // //       const url = `${BASE_URL}/Student/my-course-content/${course.course_id}`;

// // //       const res = await fetch(url, {
// // //         method: "GET",
// // //         headers: {
// // //           Authorization: `Bearer ${token}`,
// // //           Accept: "application/json",
// // //         },
// // //       });

// // //       const data = await res.json();

// // //       console.log("COURSE CONTENT RESPONSE:", data);

// // //       if (res.ok) {
// // //         const content = Array.isArray(data)
// // //           ? data
// // //           : Array.isArray(data?.data)
// // //           ? data.data
// // //           : [];

// // //         setCourseContent(content);
// // //       } else {
// // //         setCourseContent([]);

// // //         Alert.alert(
// // //           "Error",
// // //           data?.message || "Unable to fetch course content."
// // //         );
// // //       }
// // //     } catch (error) {
// // //       console.log("FETCH COURSE CONTENT ERROR:", error);
// // //       setCourseContent([]);

// // //       Alert.alert(
// // //         "Network Error",
// // //         "Unable to connect to server while fetching course content."
// // //       );
// // //     } finally {
// // //       setLoadingCourseContent(false);
// // //     }
// // //   };

// // //   // =====================================================
// // //   // GET FILE URL
// // //   // =====================================================

// // //   const getFileUrl = (filePath) => {
// // //     if (!filePath) return null;

// // //     if (
// // //       filePath.startsWith("http://") ||
// // //       filePath.startsWith("https://")
// // //     ) {
// // //       return filePath;
// // //     }

// // //     const cleanPath = filePath.replace(/^\/+/, "");
// // //     const serverRoot = BASE_URL.replace(/\/api\/?$/i, "");

// // //     return `${serverRoot}/${cleanPath}`;
// // //   };

// // //   // =====================================================
// // //   // OPEN COURSE CONTENT FILE
// // //   // =====================================================

// // //   const openCourseContentFile = async (content) => {
// // //     try {
// // //       const filePath = content?.file_path;

// // //       if (!filePath) {
// // //         Alert.alert("File Not Found", "File path is not available.");
// // //         return;
// // //       }

// // //       const fileUrl = getFileUrl(filePath);

// // //       if (!fileUrl) {
// // //         Alert.alert("File Error", "Unable to create file URL.");
// // //         return;
// // //       }

// // //       const supported = await Linking.canOpenURL(fileUrl);

// // //       if (!supported) {
// // //         Alert.alert(
// // //           "Unable to Open",
// // //           "This file cannot be opened on your device."
// // //         );
// // //         return;
// // //       }

// // //       await Linking.openURL(fileUrl);
// // //     } catch (error) {
// // //       console.log("OPEN FILE ERROR:", error);
// // //       Alert.alert("File Error", "Unable to open course content file.");
// // //     }
// // //   };

// // //   // =====================================================
// // //   // CLOSE COURSE CONTENT MODAL
// // //   // =====================================================

// // //   const closeCourseContentModal = () => {
// // //     if (loadingCourseContent) return;

// // //     setShowCourseContentModal(false);
// // //     setSelectedContentCourse(null);
// // //     setCourseContent([]);
// // //   };

// // //   // =====================================================
// // //   // ADD COURSE
// // //   // =====================================================

// // //   const addCourse = async (course, planKey) => {
// // //     if (!planKey) { Alert.alert("Choose a plan", "Select a course plan before enrolling."); return; }
// // //     if (!course?.course_id) {
// // //       Alert.alert("Error", "Invalid course information.");
// // //       return;
// // //     }

// // //     try {
// // //       setAddingId(course.course_id);

// // //       const token = await AsyncStorage.getItem("token");

// // //       if (!token) {
// // //         Alert.alert("Login Required", "Your login session has expired.");
// // //         return;
// // //       }

// // //       const res = await fetch(`${BASE_URL}/Student/add-courses`, {
// // //         method: "POST",
// // //         headers: {
// // //           "Content-Type": "application/json",
// // //           Authorization: `Bearer ${token}`,
// // //           Accept: "application/json",
// // //         },
// // //         body: JSON.stringify({
// // //           courseIds: [course.course_id],
// // //           planKey,
// // //         }),
// // //       });

// // //       const data = await res.json();

// // //       console.log("ADD COURSE RESPONSE:", data);

// // //       if (res.ok) {
// // //         setPlanCourse(null);
// // //         setChosenPlan(null);
// // //         setSelectedCourse(course);

// // //         setContentTitle("");
// // //         setContentDescription("");
// // //         setSelectedFile(null);

// // //         setShowCourses(false);
// // //         setAvailableCourses([]);
// // //         setSearchQuery("");

// // //         setShowContentModal(true);

// // //         await fetchMyCourses();
// // //       } else {
// // //         Alert.alert(
// // //           "Error",
// // //           data?.message || "Unable to add course."
// // //         );
// // //       }
// // //     } catch (error) {
// // //       console.log("ADD COURSE ERROR:", error);
// // //       Alert.alert("Error", "Unable to connect to server.");
// // //     } finally {
// // //       setAddingId(null);
// // //     }
// // //   };

// // //   // =====================================================
// // //   // MIME TYPE
// // //   // =====================================================

// // //   const getMimeTypeFromFileName = (fileName) => {
// // //     if (!fileName) return "application/octet-stream";

// // //     const extension = fileName.split(".").pop()?.toLowerCase();

// // //     switch (extension) {
// // //       case "pdf":
// // //         return "application/pdf";
// // //       case "doc":
// // //         return "application/msword";
// // //       case "docx":
// // //         return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
// // //       case "jpg":
// // //       case "jpeg":
// // //         return "image/jpeg";
// // //       case "png":
// // //         return "image/png";
// // //       default:
// // //         return "application/octet-stream";
// // //     }
// // //   };

// // //   // =====================================================
// // //   // PICK COURSE CONTENT FILE
// // //   // =====================================================

// // //   const pickCourseContent = async () => {
// // //     try {
// // //       const results = await pick({
// // //         type: [types.pdf, types.doc, types.docx, types.images],
// // //         allowMultiSelection: false,
// // //         allowVirtualFiles: false,
// // //       });

// // //       if (!results || results.length === 0) return;

// // //       const file = results[0];

// // //       if (!file.uri) {
// // //         Alert.alert("File Error", "Selected file does not have a valid URI.");
// // //         return;
// // //       }

// // //       const fileName = file.name || `course_content_${Date.now()}`;

// // //       const copyResults = await keepLocalCopy({
// // //         files: [
// // //           {
// // //             uri: file.uri,
// // //             fileName,
// // //           },
// // //         ],
// // //         destination: "cachesDirectory",
// // //       });

// // //       const copyResult = copyResults?.[0];

// // //       if (!copyResult || copyResult.status !== "success") {
// // //         Alert.alert(
// // //           "File Error",
// // //           copyResult?.copyError || "Unable to prepare selected file."
// // //         );
// // //         return;
// // //       }

// // //       const localUri = copyResult.localUri;

// // //       if (!localUri) {
// // //         Alert.alert("File Error", "Local file URI is missing.");
// // //         return;
// // //       }

// // //       const preparedFile = {
// // //         uri: localUri,
// // //         name: fileName,
// // //         type: file.type || getMimeTypeFromFileName(fileName),
// // //         size: file.size || 0,
// // //       };

// // //       setSelectedFile(preparedFile);

// // //       Alert.alert("File Selected", fileName);
// // //     } catch (error) {
// // //       if (
// // //         isErrorWithCode(error) &&
// // //         error.code === errorCodes.OPERATION_CANCELED
// // //       ) {
// // //         return;
// // //       }

// // //       console.log("FILE PICKER ERROR:", error);

// // //       Alert.alert(
// // //         "File Error",
// // //         error?.message || "Unable to select file."
// // //       );
// // //     }
// // //   };

// // //   // =====================================================
// // //   // UPLOAD COURSE CONTENT
// // //   // =====================================================

// // //   const uploadCourseContent = async () => {
// // //     if (!selectedCourse?.course_id) {
// // //       Alert.alert("Error", "Course information is missing.");
// // //       return;
// // //     }

// // //     if (!contentTitle.trim()) {
// // //       Alert.alert("Required", "Please enter Course Content title.");
// // //       return;
// // //     }

// // //     if (!selectedFile?.uri) {
// // //       Alert.alert(
// // //         "Required",
// // //         "Please select Course Content / Async Lesson Plan."
// // //       );
// // //       return;
// // //     }

// // //     const token = await AsyncStorage.getItem("token");

// // //     if (!token) {
// // //       Alert.alert(
// // //         "Login Required",
// // //         "Your login session has expired. Please login again."
// // //       );
// // //       return;
// // //     }

// // //     setUploadingContent(true);

// // //     try {
// // //       const uploadUrl = `${BASE_URL}/Student/upload-course-content`;

// // //       const filePath = selectedFile.uri.startsWith("file://")
// // //         ? selectedFile.uri.replace("file://", "")
// // //         : selectedFile.uri;

// // //       const response = await ReactNativeBlobUtil.fetch(
// // //         "POST",
// // //         uploadUrl,
// // //         {
// // //           Authorization: `Bearer ${token}`,
// // //           Accept: "application/json",
// // //           "Content-Type": "multipart/form-data",
// // //         },
// // //         [
// // //           {
// // //             name: "course_id",
// // //             data: String(selectedCourse.course_id),
// // //           },
// // //           {
// // //             name: "title",
// // //             data: contentTitle.trim(),
// // //           },
// // //           {
// // //             name: "description",
// // //             data: contentDescription.trim(),
// // //           },
// // //           {
// // //             name: "file",
// // //             filename: selectedFile.name || "course_content.jpg",
// // //             type: selectedFile.type || "image/jpeg",
// // //             data: ReactNativeBlobUtil.wrap(filePath),
// // //           },
// // //         ]
// // //       );

// // //       const status = response.info().status;

// // //       let data = {};

// // //       try {
// // //         data = response.data ? JSON.parse(response.data) : {};
// // //       } catch (error) {
// // //         console.log("UPLOAD JSON PARSE ERROR:", error);
// // //       }

// // //       console.log("UPLOAD STATUS:", status);
// // //       console.log("UPLOAD RESPONSE:", data);

// // //       if (status >= 200 && status < 300) {
// // //         Alert.alert(
// // //           "Success",
// // //           data?.message || "Course content uploaded successfully.",
// // //           [
// // //             {
// // //               text: "OK",
// // //               onPress: async () => {
// // //                 setShowContentModal(false);
// // //                 setSelectedCourse(null);
// // //                 setContentTitle("");
// // //                 setContentDescription("");
// // //                 setSelectedFile(null);

// // //                 await fetchMyCourses();
// // //               },
// // //             },
// // //           ]
// // //         );
// // //       } else {
// // //         Alert.alert(
// // //           "Upload Failed",
// // //           data?.message ||
// // //             data?.title ||
// // //             data?.error ||
// // //             response.data ||
// // //             `Upload failed. HTTP ${status}`
// // //         );
// // //       }
// // //     } catch (error) {
// // //       console.log("BLOB UPLOAD ERROR:", error);

// // //       Alert.alert(
// // //         "Upload Error",
// // //         error?.message || "Unable to upload course content."
// // //       );
// // //     } finally {
// // //       setUploadingContent(false);
// // //     }
// // //   };

// // //   // =====================================================
// // //   // CLOSE UPLOAD MODAL
// // //   // =====================================================

// // //   const closeContentModal = () => {
// // //     if (uploadingContent) return;

// // //     Alert.alert(
// // //       "Course Content Required",
// // //       "Course Content is required for this course. Are you sure you want to close?",
// // //       [
// // //         {
// // //           text: "Continue Uploading",
// // //           style: "cancel",
// // //         },
// // //         {
// // //           text: "Close",
// // //           style: "destructive",
// // //           onPress: () => {
// // //             setShowContentModal(false);
// // //             setSelectedCourse(null);
// // //             setContentTitle("");
// // //             setContentDescription("");
// // //             setSelectedFile(null);
// // //           },
// // //         },
// // //       ]
// // //     );
// // //   };

// // //   // =====================================================
// // //   // FILE NAME
// // //   // =====================================================

// // //   const getFileName = () => {
// // //     return selectedFile?.name || "No file selected";
// // //   };

// // //   // =====================================================
// // //   // FORMAT DATE
// // //   // =====================================================

// // //   const formatDate = (dateValue) => {
// // //     if (!dateValue) return "Date not available";

// // //     try {
// // //       const date = new Date(dateValue);

// // //       if (Number.isNaN(date.getTime())) {
// // //         return String(dateValue);
// // //       }

// // //       return date.toLocaleDateString("en-GB", {
// // //         day: "2-digit",
// // //         month: "short",
// // //         year: "numeric",
// // //       });
// // //     } catch {
// // //       return String(dateValue);
// // //     }
// // //   };

// // //   // =====================================================
// // //   // FILE ICON
// // //   // =====================================================

// // //   const getFileIcon = (fileName) => {
// // //     const name = String(fileName || "").toLowerCase();

// // //     if (name.endsWith(".pdf")) return "picture-as-pdf";

// // //     if (
// // //       name.endsWith(".jpg") ||
// // //       name.endsWith(".jpeg") ||
// // //       name.endsWith(".png")
// // //     ) {
// // //       return "image";
// // //     }

// // //     if (name.endsWith(".doc") || name.endsWith(".docx")) {
// // //       return "description";
// // //     }

// // //     return "insert-drive-file";
// // //   };

// // //   // =====================================================
// // //   // RENDER COURSE CODES
// // //   // =====================================================

// // //   const renderCourseCodes = (course) => {
// // //     const codes = getCourseCodes(course);

// // //     if (codes.length === 0) {
// // //       return (
// // //         <Text style={styles.noCodesText}>
// // //           No course code available
// // //         </Text>
// // //       );
// // //     }

// // //     return (
// // //       <View style={styles.codesContainer}>
// // //         {codes.map((code, index) => (
// // //           <View
// // //             key={code.course_code_id || index}
// // //             style={styles.codeBox}
// // //           >
// // //             <View style={styles.codeHeader}>
// // //               <Icon name="confirmation-number" size={14} color={PRIMARY} />
// // //               <Text style={styles.courseCodeText}>
// // //                 {code.course_code || "Code not available"}
// // //               </Text>
// // //             </View>

// // //             {code.institute ? (
// // //               <Text style={styles.codeDetail}>
// // //                 Institute: {code.institute}
// // //               </Text>
// // //             ) : null}

// // //             {code.program ? (
// // //               <Text style={styles.codeDetail}>
// // //                 Program: {code.program}
// // //               </Text>
// // //             ) : null}

// // //             {code.description ? (
// // //               <Text style={styles.codeDescription}>
// // //                 {code.description}
// // //               </Text>
// // //             ) : null}
// // //           </View>
// // //         ))}
// // //       </View>
// // //     );
// // //   };

// // //   // =====================================================
// // //   // UI
// // //   // =====================================================

// // //   return (
// // //     <SafeAreaView style={styles.container}>
// // //       <StatusBar backgroundColor="#FFFFFF" barStyle="dark-content" />

// // //       {/* HEADER */}

// // //       <View style={styles.header}>
// // //         <TouchableOpacity
// // //           style={styles.iconButton}
// // //           activeOpacity={0.7}
// // //           onPress={() => navigation.navigate("StudentDrawer")}
// // //         >
// // //           <Icon name="menu" size={24} color="#1E293B" />
// // //         </TouchableOpacity>

// // //         <View style={styles.headerCenter}>
// // //           <Image
// // //             source={require("../../../assets/images/logo.png")}
// // //             style={styles.logoImage}
// // //           />

// // //           <Text style={styles.logoText}>House of Tutor</Text>
// // //         </View>

// // //         <View style={{ width: 40 }} />
// // //       </View>
// // //       <Modal visible={!!planCourse} transparent animationType="fade"
// // //         onRequestClose={() => { if (!addingId) setPlanCourse(null); }}>
// // //         <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", padding: 22 }}>
// // //           <View style={{ backgroundColor: "white", borderRadius: 16, padding: 20 }}>
// // //             <Text style={{ fontSize: 20, fontWeight: "700", color: "#1E293B" }}>Choose your course plan</Text>
// // //             <Text style={{ color: "#64748B", marginTop: 5, marginBottom: 14 }}>{planCourse?.course_name} · 16 classes total</Text>
// // //             {coursePlans.map(plan => (
// // //               <TouchableOpacity key={plan.key} disabled={!!addingId}
// // //                 onPress={() => setChosenPlan(plan.key)}
// // //                 accessibilityRole="radio" accessibilityState={{ checked: chosenPlan === plan.key }}
// // //                 style={{ borderWidth: 2, borderColor: chosenPlan === plan.key ? PRIMARY : "#E2E8F0", borderRadius: 10, padding: 12, marginBottom: 9 }}>
// // //                 <Text style={{ color: "#1E293B", fontWeight: "700" }}>{plan.title}</Text>
// // //                 <Text style={{ color: "#475569", marginTop: 3 }}>{plan.description}</Text>
// // //               </TouchableOpacity>
// // //             ))}
// // //             <Text style={{ color: "#64748B", fontSize: 12, marginBottom: 12 }}>Your tutor and you must have enough matching weekly availability.</Text>
// // //             <TouchableOpacity disabled={!chosenPlan || !!addingId}
// // //               onPress={() => addCourse(planCourse, chosenPlan)}
// // //               style={{ backgroundColor: PRIMARY, borderRadius: 10, padding: 13, alignItems: "center", opacity: !chosenPlan || addingId ? 0.5 : 1 }}>
// // //               {addingId ? <ActivityIndicator color="white" /> : <Text style={{ color: "white", fontWeight: "700" }}>Enroll</Text>}
// // //             </TouchableOpacity>
// // //             <TouchableOpacity disabled={!!addingId} onPress={() => setPlanCourse(null)} style={{ padding: 12, alignItems: "center" }}>
// // //               <Text style={{ color: "#64748B" }}>Cancel</Text>
// // //             </TouchableOpacity>
// // //           </View>
// // //         </View>
// // //       </Modal>

// // //       {/* MAIN CONTENT */}

// // //       <View style={styles.content}>
// // //         {!showCourses ? (
// // //           <>
// // //             <View style={styles.sectionHeader}>
// // //               <View>
// // //                 <Text style={styles.pageTitle}>My Courses</Text>

// // //                 <Text style={styles.pageSubtitle}>
// // //                   {myCourses.length}{" "}
// // //                   {myCourses.length === 1 ? "course" : "courses"} currently
// // //                   enrolled
// // //                 </Text>
// // //               </View>
// // //             </View>

// // //             {loading ? (
// // //               <View style={styles.loadingState}>
// // //                 <ActivityIndicator size="large" color={PRIMARY} />
// // //                 <Text style={styles.loadingText}>
// // //                   Loading your courses...
// // //                 </Text>
// // //               </View>
// // //             ) : (
// // //               <ScrollView
// // //                 showsVerticalScrollIndicator={false}
// // //                 contentContainerStyle={styles.scrollContent}
// // //               >
// // //                 {myCourses.length > 0 ? (
// // //                   myCourses.map((course, index) => (
// // //                     <TouchableOpacity
// // //                       key={course.course_id || index}
// // //                       style={styles.courseCard}
// // //                       activeOpacity={0.75}
// // //                       onPress={() => fetchCourseContent(course)}
// // //                     >
// // //                       <View style={styles.courseIconBox}>
// // //                         <Icon name="class" size={22} color={PRIMARY} />
// // //                       </View>

// // //                       <View style={styles.courseInfo}>
// // //                         <Text style={styles.courseTitle}>
// // //                           {course.course_name}
// // //                         </Text>

// // //                         <View style={styles.activeTag}>
// // //                           <View style={styles.activeDot} />
// // //                           <Text style={styles.activeTagText}>
// // //                             Enrolled
// // //                           </Text>
// // //                         </View>

// // //                         <Text style={styles.tapContentText}>
// // //                           {course.selected_plan_type === "Accelerated" ? "Fast track" : "Normal"}: {course.selected_duration_weeks} weeks · {course.selected_classes_per_week} class(es)/week
// // //                         </Text>
// // //                         <Text style={styles.tapContentText}>
// // //                           Tap to view course content
// // //                         </Text>
// // //                       </View>

// // //                       <Icon name="chevron-right" size={24} color="#94A3B8" />
// // //                     </TouchableOpacity>
// // //                   ))
// // //                 ) : (
// // //                   <View style={styles.emptyCard}>
// // //                     <View style={styles.emptyIconCircle}>
// // //                       <Icon name="menu-book" size={36} color="#94A3B8" />
// // //                     </View>

// // //                     <Text style={styles.emptyTitle}>
// // //                       No Courses Added Yet
// // //                     </Text>

// // //                     <Text style={styles.emptySubtitle}>
// // //                       Tap the button below to browse available courses and
// // //                       start learning.
// // //                     </Text>
// // //                   </View>
// // //                 )}
// // //               </ScrollView>
// // //             )}

// // //             <TouchableOpacity
// // //               style={styles.floatingBtn}
// // //               activeOpacity={0.85}
// // //               onPress={openCourseCatalog}
// // //             >
// // //               <Icon name="add" size={28} color="#FFFFFF" />
// // //               <Text style={styles.floatingBtnText}>Add Course</Text>
// // //             </TouchableOpacity>
// // //           </>
// // //         ) : (
// // //           /* COURSE CATALOG */

// // //           <View style={styles.catalogContainer}>
// // //             <View style={styles.catalogHeader}>
// // //               <View>
// // //                 <Text style={styles.pageTitle}>Course Catalog</Text>

// // //                 <Text style={styles.pageSubtitle}>
// // //                   Search by course name or course code
// // //                 </Text>
// // //               </View>

// // //               <TouchableOpacity
// // //                 style={styles.closeButton}
// // //                 activeOpacity={0.7}
// // //                 onPress={() => {
// // //                   setShowCourses(false);
// // //                   setSearchQuery("");
// // //                   setAvailableCourses([]);
// // //                 }}
// // //               >
// // //                 <Icon name="close" size={20} color="#64748B" />
// // //               </TouchableOpacity>
// // //             </View>

// // //             {/* SEARCH INPUT */}

// // //             <View style={styles.searchBox}>
// // //               <Icon
// // //                 name="search"
// // //                 size={20}
// // //                 color="#94A3B8"
// // //                 style={styles.searchIcon}
// // //               />

// // //               <TextInput
// // //                 style={styles.searchInput}
// // //                 placeholder="Search course name or code (e.g. OOP, CS201)"
// // //                 placeholderTextColor="#94A3B8"
// // //                 value={searchQuery}
// // //                 onChangeText={setSearchQuery}
// // //                 autoCorrect={false}
// // //                 returnKeyType="search"
// // //               />

// // //               {searchQuery.length > 0 && (
// // //                 <TouchableOpacity onPress={() => setSearchQuery("")}>
// // //                   <Icon name="cancel" size={18} color="#94A3B8" />
// // //                 </TouchableOpacity>
// // //               )}
// // //             </View>

// // //             <Text style={styles.searchHint}>
// // //               Search supports partial course names and course codes.
// // //             </Text>

// // //             {loading ? (
// // //               <View style={styles.loadingState}>
// // //                 <ActivityIndicator size="large" color={PRIMARY} />
// // //                 <Text style={styles.loadingText}>
// // //                   Searching courses...
// // //                 </Text>
// // //               </View>
// // //             ) : (
// // //               <ScrollView
// // //                 showsVerticalScrollIndicator={false}
// // //                 contentContainerStyle={styles.scrollContent}
// // //                 keyboardShouldPersistTaps="handled"
// // //               >
// // //                 {availableCourses.length > 0 ? (
// // //                   <>
// // //                     <Text style={styles.resultCount}>
// // //                       {availableCourses.length}{" "}
// // //                       {availableCourses.length === 1
// // //                         ? "course found"
// // //                         : "courses found"}
// // //                     </Text>

// // //                     {availableCourses.map((course, index) => (
// // //                       <View
// // //                         key={course.course_id || index}
// // //                         style={styles.availableCard}
// // //                       >
// // //                         <View style={styles.availableCardTop}>
// // //                           <View style={styles.availableIconBox}>
// // //                             <Icon name="school" size={22} color="#0EA5E9" />
// // //                           </View>

// // //                           <View style={styles.courseInfo}>
// // //                             <Text style={styles.courseTitle}>
// // //                               {course.course_name}
// // //                             </Text>

// // //                             <Text style={styles.availableSubtext}>
// // //                               Course Content required after adding
// // //                             </Text>
// // //                           </View>

// // //                           <TouchableOpacity
// // //                             style={styles.addBtn}
// // //                             activeOpacity={0.8}
// // //                             disabled={addingId === course.course_id}
// // //                             onPress={() => { setChosenPlan(null); setPlanCourse(course); }}
// // //                           >
// // //                             {addingId === course.course_id ? (
// // //                               <ActivityIndicator
// // //                                 size="small"
// // //                                 color="#FFFFFF"
// // //                               />
// // //                             ) : (
// // //                               <>
// // //                                 <Icon name="add" size={16} color="#FFFFFF" />
// // //                                 <Text style={styles.addBtnText}>Add</Text>
// // //                               </>
// // //                             )}
// // //                           </TouchableOpacity>
// // //                         </View>

// // //                         {/* ALL ASSOCIATED COURSE CODES */}

// // //                         {renderCourseCodes(course)}
// // //                       </View>
// // //                     ))}
// // //                   </>
// // //                 ) : (
// // //                   <View style={styles.emptyCard}>
// // //                     <View style={styles.emptyIconCircle}>
// // //                       <Icon name="search-off" size={36} color="#94A3B8" />
// // //                     </View>

// // //                     <Text style={styles.emptyTitle}>
// // //                       No Courses Found
// // //                     </Text>

// // //                     <Text style={styles.emptySubtitle}>
// // //                       {searchQuery.trim()
// // //                         ? `No courses found for "${searchQuery}". Try another course name or code.`
// // //                         : "There are no additional courses available at this time."}
// // //                     </Text>
// // //                   </View>
// // //                 )}
// // //               </ScrollView>
// // //             )}
// // //           </View>
// // //         )}
// // //       </View>

// // //       {/* =====================================================
// // //           UPLOAD COURSE CONTENT MODAL
// // //       ===================================================== */}

// // //       <Modal
// // //         visible={showContentModal}
// // //         animationType="slide"
// // //         transparent
// // //         onRequestClose={closeContentModal}
// // //       >
// // //         <View style={styles.modalOverlay}>
// // //           <View style={styles.modalContainer}>
// // //             <View style={styles.modalHeader}>
// // //               <View style={styles.modalTitleArea}>
// // //                 <Text style={styles.modalTitle}>Course Content</Text>
// // //                 <Text style={styles.modalSubtitle}>
// // //                   Upload async lesson plan
// // //                 </Text>
// // //               </View>

// // //               <TouchableOpacity
// // //                 style={styles.modalCloseButton}
// // //                 disabled={uploadingContent}
// // //                 onPress={closeContentModal}
// // //               >
// // //                 <Icon name="close" size={22} color="#64748B" />
// // //               </TouchableOpacity>
// // //             </View>

// // //             <ScrollView
// // //               showsVerticalScrollIndicator={false}
// // //               contentContainerStyle={styles.modalScrollContent}
// // //               keyboardShouldPersistTaps="handled"
// // //             >
// // //               <View style={styles.selectedCourseBox}>
// // //                 <View style={styles.selectedCourseIcon}>
// // //                   <Icon name="school" size={22} color={PRIMARY} />
// // //                 </View>

// // //                 <View style={styles.selectedCourseInfo}>
// // //                   <Text style={styles.selectedCourseLabel}>
// // //                     Selected Course
// // //                   </Text>

// // //                   <Text style={styles.selectedCourseName}>
// // //                     {selectedCourse?.course_name}
// // //                   </Text>
// // //                 </View>
// // //               </View>

// // //               <View style={styles.requiredMessage}>
// // //                 <Icon name="info-outline" size={20} color="#0284C7" />

// // //                 <Text style={styles.requiredMessageText}>
// // //                   Course Content / Async Lesson Plan is required for this
// // //                   course.
// // //                 </Text>
// // //               </View>

// // //               <Text style={styles.inputLabel}>Content Title *</Text>

// // //               <TextInput
// // //                 style={styles.textInput}
// // //                 placeholder="e.g. Mathematics Lesson Plan"
// // //                 placeholderTextColor="#94A3B8"
// // //                 value={contentTitle}
// // //                 onChangeText={setContentTitle}
// // //               />

// // //               <Text style={styles.inputLabel}>Description</Text>

// // //               <TextInput
// // //                 style={[styles.textInput, styles.descriptionInput]}
// // //                 placeholder="Enter a short description..."
// // //                 placeholderTextColor="#94A3B8"
// // //                 value={contentDescription}
// // //                 onChangeText={setContentDescription}
// // //                 multiline
// // //                 numberOfLines={4}
// // //                 textAlignVertical="top"
// // //               />

// // //               <Text style={styles.inputLabel}>Course Content File *</Text>

// // //               <TouchableOpacity
// // //                 style={styles.filePickerButton}
// // //                 activeOpacity={0.8}
// // //                 onPress={pickCourseContent}
// // //                 disabled={uploadingContent}
// // //               >
// // //                 <View style={styles.fileIconBox}>
// // //                   <Icon name="cloud-upload" size={24} color={PRIMARY} />
// // //                 </View>

// // //                 <View style={styles.filePickerInfo}>
// // //                   <Text style={styles.filePickerTitle}>
// // //                     {selectedFile ? "File Selected" : "Select Course Content"}
// // //                   </Text>

// // //                   <Text
// // //                     style={styles.filePickerSubtitle}
// // //                     numberOfLines={2}
// // //                   >
// // //                     {getFileName()}
// // //                   </Text>
// // //                 </View>

// // //                 <Icon name="attach-file" size={22} color="#64748B" />
// // //               </TouchableOpacity>

// // //               <Text style={styles.allowedFilesText}>
// // //                 Allowed: PDF, DOC, DOCX, JPG, JPEG, PNG
// // //               </Text>

// // //               <TouchableOpacity
// // //                 style={[
// // //                   styles.uploadButton,
// // //                   uploadingContent && styles.disabledButton,
// // //                 ]}
// // //                 activeOpacity={0.85}
// // //                 disabled={uploadingContent}
// // //                 onPress={uploadCourseContent}
// // //               >
// // //                 {uploadingContent ? (
// // //                   <>
// // //                     <ActivityIndicator size="small" color="#FFFFFF" />
// // //                     <Text style={styles.uploadButtonText}>Uploading...</Text>
// // //                   </>
// // //                 ) : (
// // //                   <>
// // //                     <Icon name="cloud-upload" size={20} color="#FFFFFF" />
// // //                     <Text style={styles.uploadButtonText}>
// // //                       Upload Course Content
// // //                     </Text>
// // //                   </>
// // //                 )}
// // //               </TouchableOpacity>

// // //               <TouchableOpacity
// // //                 style={styles.cancelButton}
// // //                 disabled={uploadingContent}
// // //                 onPress={closeContentModal}
// // //               >
// // //                 <Text style={styles.cancelButtonText}>Cancel</Text>
// // //               </TouchableOpacity>
// // //             </ScrollView>
// // //           </View>
// // //         </View>
// // //       </Modal>

// // //       {/* =====================================================
// // //           VIEW COURSE CONTENT MODAL
// // //       ===================================================== */}

// // //       <Modal
// // //         visible={showCourseContentModal}
// // //         animationType="slide"
// // //         transparent
// // //         onRequestClose={closeCourseContentModal}
// // //       >
// // //         <View style={styles.modalOverlay}>
// // //           <View style={styles.contentModalContainer}>
// // //             <View style={styles.modalHeader}>
// // //               <View style={styles.modalTitleArea}>
// // //                 <Text style={styles.modalTitle}>Course Content</Text>

// // //                 <Text style={styles.modalSubtitle}>
// // //                   {selectedContentCourse?.course_name}
// // //                 </Text>
// // //               </View>

// // //               <TouchableOpacity
// // //                 style={styles.modalCloseButton}
// // //                 onPress={closeCourseContentModal}
// // //                 disabled={loadingCourseContent}
// // //               >
// // //                 <Icon name="close" size={22} color="#64748B" />
// // //               </TouchableOpacity>
// // //             </View>

// // //             {loadingCourseContent ? (
// // //               <View style={styles.contentLoading}>
// // //                 <ActivityIndicator size="large" color={PRIMARY} />
// // //                 <Text style={styles.loadingText}>
// // //                   Loading course content...
// // //                 </Text>
// // //               </View>
// // //             ) : (
// // //               <ScrollView
// // //                 showsVerticalScrollIndicator={false}
// // //                 contentContainerStyle={styles.contentList}
// // //               >
// // //                 {courseContent.length > 0 ? (
// // //                   <>
// // //                     <View style={styles.contentCountBox}>
// // //                       <Icon name="library-books" size={20} color={PRIMARY} />

// // //                       <Text style={styles.contentCountText}>
// // //                         {courseContent.length}{" "}
// // //                         {courseContent.length === 1 ? "content" : "contents"}{" "}
// // //                         uploaded
// // //                       </Text>
// // //                     </View>

// // //                     {courseContent.map((item, index) => (
// // //                       <View
// // //                         key={item.content_id || index}
// // //                         style={styles.contentCard}
// // //                       >
// // //                         <View style={styles.contentFileIcon}>
// // //                           <Icon
// // //                             name={getFileIcon(item.file_name)}
// // //                             size={26}
// // //                             color={PRIMARY}
// // //                           />
// // //                         </View>

// // //                         <View style={styles.contentInfo}>
// // //                           <Text style={styles.contentTitle}>
// // //                             {item.title}
// // //                           </Text>

// // //                           {item.description ? (
// // //                             <Text style={styles.contentDescription}>
// // //                               {item.description}
// // //                             </Text>
// // //                           ) : null}

// // //                           <View style={styles.fileNameRow}>
// // //                             <Icon name="attach-file" size={14} color="#64748B" />

// // //                             <Text
// // //                               style={styles.contentFileName}
// // //                               numberOfLines={2}
// // //                             >
// // //                               {item.file_name || "Course content file"}
// // //                             </Text>
// // //                           </View>

// // //                           <View style={styles.dateRow}>
// // //                             <Icon
// // //                               name="calendar-today"
// // //                               size={13}
// // //                               color="#94A3B8"
// // //                             />

// // //                             <Text style={styles.contentDate}>
// // //                               Uploaded: {formatDate(item.uploaded_date)}
// // //                             </Text>
// // //                           </View>
// // //                         </View>

// // //                         <TouchableOpacity
// // //                           style={styles.openFileButton}
// // //                           activeOpacity={0.8}
// // //                           onPress={() => openCourseContentFile(item)}
// // //                         >
// // //                           <Icon name="open-in-new" size={18} color="#FFFFFF" />
// // //                           <Text style={styles.openFileText}>Open</Text>
// // //                         </TouchableOpacity>
// // //                       </View>
// // //                     ))}
// // //                   </>
// // //                 ) : (
// // //                   <View style={styles.noContentBox}>
// // //                     <View style={styles.noContentIcon}>
// // //                       <Icon name="folder-open" size={40} color="#94A3B8" />
// // //                     </View>

// // //                     <Text style={styles.noContentTitle}>
// // //                       No Course Content
// // //                     </Text>

// // //                     <Text style={styles.noContentText}>
// // //                       No course content or async lesson plan has been uploaded
// // //                       for this course yet.
// // //                     </Text>
// // //                   </View>
// // //                 )}
// // //               </ScrollView>
// // //             )}

// // //             <TouchableOpacity
// // //               style={styles.contentCloseButton}
// // //               onPress={closeCourseContentModal}
// // //               disabled={loadingCourseContent}
// // //             >
// // //               <Text style={styles.contentCloseButtonText}>Close</Text>
// // //             </TouchableOpacity>
// // //           </View>
// // //         </View>
// // //       </Modal>

// // //       {/* BOTTOM NAVIGATION */}

// // //       <View style={styles.bottomNav}>
// // //         <TouchableOpacity
// // //           style={styles.navItem}
// // //           activeOpacity={0.7}
// // //           onPress={() => navigation.navigate("StudentHome")}
// // //         >
// // //           <Icon name="calendar-today" size={22} color="#94A3B8" />
// // //           <Text style={styles.navText}>Schedule</Text>
// // //         </TouchableOpacity>

// // //         <TouchableOpacity style={styles.navItem} activeOpacity={0.7}>
// // //           <View style={styles.activeNavIndicator}>
// // //             <Icon name="library-add" size={22} color={PRIMARY} />
// // //             <Text style={styles.navTextActive}>Add Courses</Text>
// // //           </View>
// // //         </TouchableOpacity>

// // //         <TouchableOpacity
// // //           style={styles.navItem}
// // //           activeOpacity={0.7}
// // //           onPress={() => navigation.navigate("StudentCourses")}
// // //         >
// // //           <Icon name="menu-book" size={22} color="#94A3B8" />
// // //           <Text style={styles.navText}>Courses</Text>
// // //         </TouchableOpacity>

// // //         <TouchableOpacity
// // //           style={styles.navItem}
// // //           activeOpacity={0.7}
// // //           onPress={() => navigation.navigate("StudentAllClasses")}
// // //         >
// // //           <Icon name="school" size={22} color="#94A3B8" />
// // //           <Text style={styles.navText}>Classes</Text>
// // //         </TouchableOpacity>
// // //       </View>
// // //     </SafeAreaView>
// // //   );
// // // };

// // // export default StudentAddCourses;

// // // // =====================================================
// // // // STYLES
// // // // =====================================================

// // // const styles = StyleSheet.create({
// // //   container: {
// // //     flex: 1,
// // //     backgroundColor: "#F8FAFC",
// // //   },

// // //   header: {
// // //     height: 60,
// // //     backgroundColor: "#FFFFFF",
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     justifyContent: "space-between",
// // //     paddingHorizontal: 16,
// // //     borderBottomWidth: 1,
// // //     borderBottomColor: "#F1F5F9",
// // //   },

// // //   iconButton: {
// // //     width: 40,
// // //     height: 40,
// // //     borderRadius: 10,
// // //     backgroundColor: "#F8FAFC",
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
// // //     resizeMode: "contain",
// // //     marginRight: 8,
// // //   },

// // //   logoText: {
// // //     fontSize: 16,
// // //     fontWeight: "700",
// // //     color: PRIMARY,
// // //     letterSpacing: -0.3,
// // //   },

// // //   content: {
// // //     flex: 1,
// // //     paddingHorizontal: 20,
// // //     paddingTop: 20,
// // //   },

// // //   sectionHeader: {
// // //     flexDirection: "row",
// // //     justifyContent: "space-between",
// // //     alignItems: "center",
// // //     marginBottom: 16,
// // //   },

// // //   pageTitle: {
// // //     fontSize: 22,
// // //     fontWeight: "800",
// // //     color: "#0F172A",
// // //     letterSpacing: -0.5,
// // //   },

// // //   pageSubtitle: {
// // //     fontSize: 13,
// // //     color: "#64748B",
// // //     marginTop: 2,
// // //   },

// // //   scrollContent: {
// // //     paddingBottom: 120,
// // //   },

// // //   loadingState: {
// // //     flex: 1,
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //     marginTop: 60,
// // //   },

// // //   loadingText: {
// // //     marginTop: 12,
// // //     fontSize: 14,
// // //     color: "#64748B",
// // //     fontWeight: "500",
// // //   },

// // //   courseCard: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     backgroundColor: "#FFFFFF",
// // //     borderRadius: 14,
// // //     padding: 16,
// // //     marginBottom: 12,
// // //     borderWidth: 1,
// // //     borderColor: "#E2E8F0",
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

// // //   courseIconBox: {
// // //     width: 44,
// // //     height: 44,
// // //     borderRadius: 12,
// // //     backgroundColor: "#EEF2FF",
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //     marginRight: 14,
// // //   },

// // //   courseInfo: {
// // //     flex: 1,
// // //   },

// // //   courseTitle: {
// // //     fontSize: 15,
// // //     fontWeight: "700",
// // //     color: "#1E293B",
// // //   },

// // //   activeTag: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     marginTop: 4,
// // //   },

// // //   activeDot: {
// // //     width: 6,
// // //     height: 6,
// // //     borderRadius: 3,
// // //     backgroundColor: "#10B981",
// // //     marginRight: 6,
// // //   },

// // //   activeTagText: {
// // //     fontSize: 12,
// // //     fontWeight: "600",
// // //     color: "#10B981",
// // //   },

// // //   tapContentText: {
// // //     fontSize: 11,
// // //     color: "#64748B",
// // //     marginTop: 5,
// // //   },

// // //   catalogContainer: {
// // //     flex: 1,
// // //   },

// // //   catalogHeader: {
// // //     flexDirection: "row",
// // //     justifyContent: "space-between",
// // //     alignItems: "flex-start",
// // //     marginBottom: 16,
// // //   },

// // //   closeButton: {
// // //     width: 36,
// // //     height: 36,
// // //     borderRadius: 18,
// // //     backgroundColor: "#E2E8F0",
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //   },

// // //   searchBox: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     backgroundColor: "#FFFFFF",
// // //     borderWidth: 1,
// // //     borderColor: "#E2E8F0",
// // //     borderRadius: 12,
// // //     paddingHorizontal: 12,
// // //     height: 48,
// // //     marginBottom: 5,
// // //   },

// // //   searchIcon: {
// // //     marginRight: 8,
// // //   },

// // //   searchInput: {
// // //     flex: 1,
// // //     fontSize: 14,
// // //     color: "#0F172A",
// // //   },

// // //   searchHint: {
// // //     color: "#94A3B8",
// // //     fontSize: 11,
// // //     marginBottom: 12,
// // //   },

// // //   resultCount: {
// // //     fontSize: 12,
// // //     fontWeight: "700",
// // //     color: "#64748B",
// // //     marginBottom: 10,
// // //   },

// // //   availableCard: {
// // //     backgroundColor: "#FFFFFF",
// // //     borderRadius: 14,
// // //     padding: 14,
// // //     marginBottom: 12,
// // //     borderWidth: 1,
// // //     borderColor: "#E2E8F0",
// // //   },

// // //   availableCardTop: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //   },

// // //   availableIconBox: {
// // //     width: 42,
// // //     height: 42,
// // //     borderRadius: 12,
// // //     backgroundColor: "#F0F9FF",
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //     marginRight: 12,
// // //   },

// // //   availableSubtext: {
// // //     fontSize: 12,
// // //     color: "#64748B",
// // //     marginTop: 3,
// // //   },

// // //   addBtn: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     backgroundColor: PRIMARY,
// // //     paddingHorizontal: 14,
// // //     paddingVertical: 8,
// // //     borderRadius: 8,
// // //     minWidth: 70,
// // //     justifyContent: "center",
// // //   },

// // //   addBtnText: {
// // //     color: "#FFFFFF",
// // //     fontSize: 13,
// // //     fontWeight: "700",
// // //     marginLeft: 2,
// // //   },

// // //   codesContainer: {
// // //     marginTop: 12,
// // //     borderTopWidth: 1,
// // //     borderTopColor: "#F1F5F9",
// // //     paddingTop: 10,
// // //   },

// // //   codeBox: {
// // //     backgroundColor: "#F8FAFC",
// // //     borderRadius: 9,
// // //     padding: 10,
// // //     marginBottom: 7,
// // //     borderWidth: 1,
// // //     borderColor: "#E2E8F0",
// // //   },

// // //   codeHeader: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //   },

// // //   courseCodeText: {
// // //     fontSize: 13,
// // //     fontWeight: "800",
// // //     color: PRIMARY,
// // //     marginLeft: 6,
// // //   },

// // //   codeDetail: {
// // //     fontSize: 11,
// // //     color: "#64748B",
// // //     marginTop: 4,
// // //   },

// // //   codeDescription: {
// // //     fontSize: 11,
// // //     color: "#64748B",
// // //     marginTop: 5,
// // //     lineHeight: 16,
// // //   },

// // //   noCodesText: {
// // //     fontSize: 11,
// // //     color: "#94A3B8",
// // //     marginTop: 10,
// // //   },

// // //   emptyCard: {
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //     paddingVertical: 48,
// // //     paddingHorizontal: 24,
// // //     backgroundColor: "#FFFFFF",
// // //     borderRadius: 16,
// // //     borderWidth: 1,
// // //     borderColor: "#E2E8F0",
// // //     marginTop: 10,
// // //   },

// // //   emptyIconCircle: {
// // //     width: 64,
// // //     height: 64,
// // //     borderRadius: 32,
// // //     backgroundColor: "#F1F5F9",
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //     marginBottom: 14,
// // //   },

// // //   emptyTitle: {
// // //     fontSize: 16,
// // //     fontWeight: "700",
// // //     color: "#1E293B",
// // //   },

// // //   emptySubtitle: {
// // //     fontSize: 13,
// // //     color: "#64748B",
// // //     textAlign: "center",
// // //     marginTop: 6,
// // //     lineHeight: 18,
// // //   },

// // //   floatingBtn: {
// // //     position: "absolute",
// // //     right: 20,
// // //     bottom: 80,
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     backgroundColor: PRIMARY,
// // //     paddingHorizontal: 20,
// // //     paddingVertical: 14,
// // //     borderRadius: 30,
// // //     ...Platform.select({
// // //       ios: {
// // //         shadowColor: PRIMARY,
// // //         shadowOffset: { width: 0, height: 6 },
// // //         shadowOpacity: 0.35,
// // //         shadowRadius: 10,
// // //       },
// // //       android: {
// // //         elevation: 8,
// // //       },
// // //     }),
// // //   },

// // //   floatingBtnText: {
// // //     color: "#FFFFFF",
// // //     fontWeight: "700",
// // //     fontSize: 14,
// // //     marginLeft: 6,
// // //   },

// // //   modalOverlay: {
// // //     flex: 1,
// // //     backgroundColor: "rgba(15, 23, 42, 0.55)",
// // //     justifyContent: "flex-end",
// // //   },

// // //   modalContainer: {
// // //     backgroundColor: "#FFFFFF",
// // //     borderTopLeftRadius: 24,
// // //     borderTopRightRadius: 24,
// // //     maxHeight: "92%",
// // //     paddingTop: 8,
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

// // //   modalTitleArea: {
// // //     flex: 1,
// // //   },

// // //   modalTitle: {
// // //     fontSize: 20,
// // //     fontWeight: "800",
// // //     color: "#0F172A",
// // //   },

// // //   modalSubtitle: {
// // //     fontSize: 13,
// // //     color: "#64748B",
// // //     marginTop: 3,
// // //   },

// // //   modalCloseButton: {
// // //     width: 38,
// // //     height: 38,
// // //     borderRadius: 19,
// // //     backgroundColor: "#F1F5F9",
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //   },

// // //   modalScrollContent: {
// // //     padding: 20,
// // //     paddingBottom: 40,
// // //   },

// // //   selectedCourseBox: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     backgroundColor: "#F8FAFC",
// // //     borderRadius: 14,
// // //     padding: 14,
// // //     borderWidth: 1,
// // //     borderColor: "#E2E8F0",
// // //     marginBottom: 14,
// // //   },

// // //   selectedCourseIcon: {
// // //     width: 44,
// // //     height: 44,
// // //     borderRadius: 12,
// // //     backgroundColor: "#EEF2FF",
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //     marginRight: 12,
// // //   },

// // //   selectedCourseInfo: {
// // //     flex: 1,
// // //   },

// // //   selectedCourseLabel: {
// // //     fontSize: 11,
// // //     color: "#64748B",
// // //     fontWeight: "600",
// // //     marginBottom: 3,
// // //   },

// // //   selectedCourseName: {
// // //     fontSize: 16,
// // //     color: "#0F172A",
// // //     fontWeight: "800",
// // //   },

// // //   requiredMessage: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     backgroundColor: "#F0F9FF",
// // //     borderWidth: 1,
// // //     borderColor: "#BAE6FD",
// // //     borderRadius: 12,
// // //     padding: 12,
// // //     marginBottom: 18,
// // //   },

// // //   requiredMessageText: {
// // //     flex: 1,
// // //     fontSize: 12,
// // //     color: "#0369A1",
// // //     marginLeft: 8,
// // //     lineHeight: 18,
// // //     fontWeight: "500",
// // //   },

// // //   inputLabel: {
// // //     fontSize: 13,
// // //     fontWeight: "700",
// // //     color: "#334155",
// // //     marginBottom: 7,
// // //     marginTop: 4,
// // //   },

// // //   textInput: {
// // //     height: 48,
// // //     borderWidth: 1,
// // //     borderColor: "#CBD5E1",
// // //     borderRadius: 10,
// // //     paddingHorizontal: 14,
// // //     fontSize: 14,
// // //     color: "#0F172A",
// // //     backgroundColor: "#FFFFFF",
// // //     marginBottom: 14,
// // //   },

// // //   descriptionInput: {
// // //     height: 100,
// // //     paddingTop: 12,
// // //   },

// // //   filePickerButton: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     backgroundColor: "#F8FAFC",
// // //     borderWidth: 1,
// // //     borderColor: "#CBD5E1",
// // //     borderStyle: "dashed",
// // //     borderRadius: 12,
// // //     padding: 12,
// // //     minHeight: 70,
// // //   },

// // //   fileIconBox: {
// // //     width: 44,
// // //     height: 44,
// // //     borderRadius: 10,
// // //     backgroundColor: "#EEF2FF",
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //     marginRight: 12,
// // //   },

// // //   filePickerInfo: {
// // //     flex: 1,
// // //   },

// // //   filePickerTitle: {
// // //     fontSize: 14,
// // //     fontWeight: "700",
// // //     color: "#1E293B",
// // //   },

// // //   filePickerSubtitle: {
// // //     fontSize: 12,
// // //     color: "#64748B",
// // //     marginTop: 3,
// // //   },

// // //   allowedFilesText: {
// // //     fontSize: 11,
// // //     color: "#94A3B8",
// // //     marginTop: 7,
// // //     marginBottom: 20,
// // //   },

// // //   uploadButton: {
// // //     height: 50,
// // //     borderRadius: 12,
// // //     backgroundColor: PRIMARY,
// // //     flexDirection: "row",
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //   },

// // //   disabledButton: {
// // //     opacity: 0.7,
// // //   },

// // //   uploadButtonText: {
// // //     color: "#FFFFFF",
// // //     fontSize: 14,
// // //     fontWeight: "800",
// // //     marginLeft: 8,
// // //   },

// // //   cancelButton: {
// // //     height: 48,
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //     marginTop: 8,
// // //   },

// // //   cancelButtonText: {
// // //     fontSize: 14,
// // //     fontWeight: "700",
// // //     color: "#64748B",
// // //   },

// // //   contentModalContainer: {
// // //     backgroundColor: "#FFFFFF",
// // //     borderTopLeftRadius: 24,
// // //     borderTopRightRadius: 24,
// // //     maxHeight: "90%",
// // //     minHeight: "55%",
// // //   },

// // //   contentLoading: {
// // //     flex: 1,
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //     minHeight: 300,
// // //   },

// // //   contentList: {
// // //     padding: 20,
// // //     paddingBottom: 100,
// // //   },

// // //   contentCountBox: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     backgroundColor: "#EEF2FF",
// // //     borderRadius: 12,
// // //     paddingHorizontal: 14,
// // //     paddingVertical: 11,
// // //     marginBottom: 14,
// // //   },

// // //   contentCountText: {
// // //     fontSize: 13,
// // //     fontWeight: "700",
// // //     color: PRIMARY,
// // //     marginLeft: 8,
// // //   },

// // //   contentCard: {
// // //     backgroundColor: "#FFFFFF",
// // //     borderWidth: 1,
// // //     borderColor: "#E2E8F0",
// // //     borderRadius: 16,
// // //     padding: 14,
// // //     marginBottom: 12,
// // //   },

// // //   contentFileIcon: {
// // //     width: 48,
// // //     height: 48,
// // //     borderRadius: 12,
// // //     backgroundColor: "#EEF2FF",
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //     marginBottom: 10,
// // //   },

// // //   contentInfo: {
// // //     width: "100%",
// // //   },

// // //   contentTitle: {
// // //     fontSize: 16,
// // //     fontWeight: "800",
// // //     color: "#0F172A",
// // //     marginBottom: 6,
// // //   },

// // //   contentDescription: {
// // //     fontSize: 13,
// // //     color: "#64748B",
// // //     lineHeight: 19,
// // //     marginBottom: 9,
// // //   },

// // //   fileNameRow: {
// // //     flexDirection: "row",
// // //     alignItems: "flex-start",
// // //     marginTop: 3,
// // //   },

// // //   contentFileName: {
// // //     flex: 1,
// // //     fontSize: 12,
// // //     color: "#475569",
// // //     marginLeft: 5,
// // //   },

// // //   dateRow: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     marginTop: 7,
// // //   },

// // //   contentDate: {
// // //     fontSize: 11,
// // //     color: "#94A3B8",
// // //     marginLeft: 5,
// // //   },

// // //   openFileButton: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //     backgroundColor: PRIMARY,
// // //     borderRadius: 10,
// // //     paddingVertical: 11,
// // //     marginTop: 12,
// // //   },

// // //   openFileText: {
// // //     color: "#FFFFFF",
// // //     fontSize: 13,
// // //     fontWeight: "800",
// // //     marginLeft: 6,
// // //   },

// // //   noContentBox: {
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //     paddingHorizontal: 25,
// // //     paddingVertical: 55,
// // //   },

// // //   noContentIcon: {
// // //     width: 76,
// // //     height: 76,
// // //     borderRadius: 38,
// // //     backgroundColor: "#F1F5F9",
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //     marginBottom: 16,
// // //   },

// // //   noContentTitle: {
// // //     fontSize: 18,
// // //     fontWeight: "800",
// // //     color: "#1E293B",
// // //   },

// // //   noContentText: {
// // //     fontSize: 13,
// // //     color: "#64748B",
// // //     textAlign: "center",
// // //     lineHeight: 19,
// // //     marginTop: 7,
// // //   },

// // //   contentCloseButton: {
// // //     position: "absolute",
// // //     bottom: 15,
// // //     left: 20,
// // //     right: 20,
// // //     height: 48,
// // //     borderRadius: 12,
// // //     backgroundColor: "#F1F5F9",
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //   },

// // //   contentCloseButtonText: {
// // //     fontSize: 14,
// // //     fontWeight: "800",
// // //     color: "#475569",
// // //   },

// // //   bottomNav: {
// // //     flexDirection: "row",
// // //     justifyContent: "space-around",
// // //     alignItems: "center",
// // //     height: 64,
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
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //   },

// // //   activeNavIndicator: {
// // //     alignItems: "center",
// // //   },

// // //   navText: {
// // //     fontSize: 11,
// // //     color: "#94A3B8",
// // //     fontWeight: "500",
// // //     marginTop: 3,
// // //   },

// // //   navTextActive: {
// // //     fontSize: 11,
// // //     color: PRIMARY,
// // //     fontWeight: "700",
// // //     marginTop: 3,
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
// // // //   TextInput,
// // // //   StatusBar,
// // // //   Platform,
// // // //   ActivityIndicator,
// // // //   Modal,
// // // //   Linking,
// // // // } from "react-native";

// // // // import Icon from "react-native-vector-icons/MaterialIcons";
// // // // import AsyncStorage from "@react-native-async-storage/async-storage";
// // // // import ReactNativeBlobUtil from "react-native-blob-util";

// // // // import {
// // // //   pick,
// // // //   types,
// // // //   keepLocalCopy,
// // // //   isErrorWithCode,
// // // //   errorCodes,
// // // // } from "@react-native-documents/picker";

// // // // import colors from "../utils/colors";
// // // // import { BASE_URL } from "../../config/api";

// // // // const PRIMARY = colors.primary || "#1E8E7E";

// // // // const StudentAddCourses = ({ navigation }) => {
// // // //   // =====================================================
// // // //   // COURSES
// // // //   // =====================================================

// // // //   const [myCourses, setMyCourses] = useState([]);
// // // //   const [availableCourses, setAvailableCourses] = useState([]);

// // // //   const [showCourses, setShowCourses] = useState(false);
// // // //   const [searchQuery, setSearchQuery] = useState("");

// // // //   const [loading, setLoading] = useState(false);
// // // //   const [addingId, setAddingId] = useState(null);

// // // //   // =====================================================
// // // //   // UPLOAD COURSE CONTENT
// // // //   // =====================================================

// // // //   const [showContentModal, setShowContentModal] = useState(false);
// // // //   const [selectedCourse, setSelectedCourse] = useState(null);

// // // //   const [contentTitle, setContentTitle] = useState("");
// // // //   const [contentDescription, setContentDescription] = useState("");
// // // //   const [selectedFile, setSelectedFile] = useState(null);
// // // //   const [uploadingContent, setUploadingContent] = useState(false);

// // // //   // =====================================================
// // // //   // VIEW COURSE CONTENT
// // // //   // =====================================================

// // // //   const [showCourseContentModal, setShowCourseContentModal] =
// // // //     useState(false);

// // // //   const [courseContent, setCourseContent] = useState([]);
// // // //   const [selectedContentCourse, setSelectedContentCourse] = useState(null);
// // // //   const [loadingCourseContent, setLoadingCourseContent] = useState(false);

// // // //   // =====================================================
// // // //   // INITIAL LOAD
// // // //   // =====================================================

// // // //   useEffect(() => {
// // // //     fetchMyCourses();
// // // //   }, []);

// // // //   // =====================================================
// // // //   // FETCH MY COURSES
// // // //   // =====================================================

// // // //   const fetchMyCourses = async () => {
// // // //     try {
// // // //       setLoading(true);

// // // //       const token = await AsyncStorage.getItem("token");

// // // //       if (!token) {
// // // //         Alert.alert("Login Required", "Your login session has expired.");
// // // //         return;
// // // //       }

// // // //       const res = await fetch(
// // // //         `${BASE_URL}/Student/my-courses-for-student-add-courses`,
// // // //         {
// // // //           method: "GET",
// // // //           headers: {
// // // //             Authorization: `Bearer ${token}`,
// // // //             Accept: "application/json",
// // // //           },
// // // //         }
// // // //       );

// // // //       const data = await res.json();

// // // //       console.log("MY COURSES RESPONSE:", data);

// // // //       if (res.ok) {
// // // //         const courses = Array.isArray(data)
// // // //           ? data
// // // //           : Array.isArray(data?.data)
// // // //           ? data.data
// // // //           : [];

// // // //         setMyCourses(courses);
// // // //       } else {
// // // //         Alert.alert(
// // // //           "Error",
// // // //           data?.message || "Unable to fetch your courses."
// // // //         );
// // // //       }
// // // //     } catch (error) {
// // // //       console.log("FETCH MY COURSES ERROR:", error);
// // // //       Alert.alert("Network Error", "Unable to connect to server.");
// // // //     } finally {
// // // //       setLoading(false);
// // // //     }
// // // //   };

// // // //   // =====================================================
// // // //   // OPEN COURSE CATALOG
// // // //   // =====================================================

// // // //   const openCourseCatalog = () => {
// // // //     setSearchQuery("");
// // // //     setAvailableCourses([]);
// // // //     setShowCourses(true);
// // // //   };

// // // //   // =====================================================
// // // //   // FETCH COURSES FROM BACKEND
// // // //   // Backend:
// // // //   // GET /Student/all-courses?search=courseNameOrCode
// // // //   // =====================================================

// // // //   const fetchAllCourses = async (search = "") => {
// // // //     try {
// // // //       setLoading(true);

// // // //       const token = await AsyncStorage.getItem("token");

// // // //       if (!token) {
// // // //         Alert.alert("Login Required", "Your login session has expired.");
// // // //         setShowCourses(false);
// // // //         return;
// // // //       }

// // // //       const trimmedSearch = search.trim();

// // // //       const url = trimmedSearch
// // // //         ? `${BASE_URL}/Student/all-courses?search=${encodeURIComponent(
// // // //             trimmedSearch
// // // //           )}`
// // // //         : `${BASE_URL}/Student/all-courses`;

// // // //       console.log("FETCH ALL COURSES URL:", url);

// // // //       const res = await fetch(url, {
// // // //         method: "GET",
// // // //         headers: {
// // // //           Authorization: `Bearer ${token}`,
// // // //           Accept: "application/json",
// // // //         },
// // // //       });

// // // //       const responseData = await res.json();

// // // //       console.log("ALL COURSES RESPONSE:", responseData);

// // // //       if (res.ok && responseData?.success !== false) {
// // // //         // New backend response:
// // // //         // {
// // // //         //   success: true,
// // // //         //   message: "...",
// // // //         //   total: 2,
// // // //         //   data: [...]
// // // //         // }

// // // //         const courses = Array.isArray(responseData?.data)
// // // //           ? responseData.data
// // // //           : Array.isArray(responseData)
// // // //           ? responseData
// // // //           : [];

// // // //         setAvailableCourses(courses);
// // // //       } else {
// // // //         setAvailableCourses([]);

// // // //         Alert.alert(
// // // //           "Error",
// // // //           responseData?.message || "Unable to load courses."
// // // //         );
// // // //       }
// // // //     } catch (error) {
// // // //       console.log("FETCH ALL COURSES ERROR:", error);

// // // //       setAvailableCourses([]);

// // // //       Alert.alert("Network Error", "Unable to connect to server.");
// // // //     } finally {
// // // //       setLoading(false);
// // // //     }
// // // //   };

// // // //   // =====================================================
// // // //   // SERVER SEARCH WITH DEBOUNCE
// // // //   // Search by course name OR course code
// // // //   // =====================================================

// // // //   useEffect(() => {
// // // //     if (!showCourses) {
// // // //       return;
// // // //     }

// // // //     const timer = setTimeout(() => {
// // // //       fetchAllCourses(searchQuery);
// // // //     }, 400);

// // // //     return () => clearTimeout(timer);
// // // //   }, [searchQuery, showCourses]);

// // // //   // =====================================================
// // // //   // COURSE CODES DISPLAY
// // // //   // =====================================================

// // // //   const getCourseCodes = (course) => {
// // // //     if (!Array.isArray(course?.course_codes)) {
// // // //       return [];
// // // //     }

// // // //     return course.course_codes;
// // // //   };

// // // //   // =====================================================
// // // //   // FETCH COURSE CONTENT
// // // //   // =====================================================

// // // //   const fetchCourseContent = async (course) => {
// // // //     if (!course?.course_id) {
// // // //       Alert.alert("Error", "Course information is missing.");
// // // //       return;
// // // //     }

// // // //     setSelectedContentCourse(course);
// // // //     setCourseContent([]);
// // // //     setShowCourseContentModal(true);
// // // //     setLoadingCourseContent(true);

// // // //     try {
// // // //       const token = await AsyncStorage.getItem("token");

// // // //       if (!token) {
// // // //         Alert.alert("Login Required", "Your login session has expired.");
// // // //         setShowCourseContentModal(false);
// // // //         return;
// // // //       }

// // // //       const url = `${BASE_URL}/Student/my-course-content/${course.course_id}`;

// // // //       const res = await fetch(url, {
// // // //         method: "GET",
// // // //         headers: {
// // // //           Authorization: `Bearer ${token}`,
// // // //           Accept: "application/json",
// // // //         },
// // // //       });

// // // //       const data = await res.json();

// // // //       console.log("COURSE CONTENT RESPONSE:", data);

// // // //       if (res.ok) {
// // // //         const content = Array.isArray(data)
// // // //           ? data
// // // //           : Array.isArray(data?.data)
// // // //           ? data.data
// // // //           : [];

// // // //         setCourseContent(content);
// // // //       } else {
// // // //         setCourseContent([]);

// // // //         Alert.alert(
// // // //           "Error",
// // // //           data?.message || "Unable to fetch course content."
// // // //         );
// // // //       }
// // // //     } catch (error) {
// // // //       console.log("FETCH COURSE CONTENT ERROR:", error);
// // // //       setCourseContent([]);

// // // //       Alert.alert(
// // // //         "Network Error",
// // // //         "Unable to connect to server while fetching course content."
// // // //       );
// // // //     } finally {
// // // //       setLoadingCourseContent(false);
// // // //     }
// // // //   };

// // // //   // =====================================================
// // // //   // GET FILE URL
// // // //   // =====================================================

// // // //   const getFileUrl = (filePath) => {
// // // //     if (!filePath) return null;

// // // //     if (
// // // //       filePath.startsWith("http://") ||
// // // //       filePath.startsWith("https://")
// // // //     ) {
// // // //       return filePath;
// // // //     }

// // // //     const cleanPath = filePath.replace(/^\/+/, "");
// // // //     const serverRoot = BASE_URL.replace(/\/api\/?$/i, "");

// // // //     return `${serverRoot}/${cleanPath}`;
// // // //   };

// // // //   // =====================================================
// // // //   // OPEN COURSE CONTENT FILE
// // // //   // =====================================================

// // // //   const openCourseContentFile = async (content) => {
// // // //     try {
// // // //       const filePath = content?.file_path;

// // // //       if (!filePath) {
// // // //         Alert.alert("File Not Found", "File path is not available.");
// // // //         return;
// // // //       }

// // // //       const fileUrl = getFileUrl(filePath);

// // // //       if (!fileUrl) {
// // // //         Alert.alert("File Error", "Unable to create file URL.");
// // // //         return;
// // // //       }

// // // //       const supported = await Linking.canOpenURL(fileUrl);

// // // //       if (!supported) {
// // // //         Alert.alert(
// // // //           "Unable to Open",
// // // //           "This file cannot be opened on your device."
// // // //         );
// // // //         return;
// // // //       }

// // // //       await Linking.openURL(fileUrl);
// // // //     } catch (error) {
// // // //       console.log("OPEN FILE ERROR:", error);
// // // //       Alert.alert("File Error", "Unable to open course content file.");
// // // //     }
// // // //   };

// // // //   // =====================================================
// // // //   // CLOSE COURSE CONTENT MODAL
// // // //   // =====================================================

// // // //   const closeCourseContentModal = () => {
// // // //     if (loadingCourseContent) return;

// // // //     setShowCourseContentModal(false);
// // // //     setSelectedContentCourse(null);
// // // //     setCourseContent([]);
// // // //   };

// // // //   // =====================================================
// // // //   // ADD COURSE
// // // //   // =====================================================

// // // //   const addCourse = async (course) => {
// // // //     if (!course?.course_id) {
// // // //       Alert.alert("Error", "Invalid course information.");
// // // //       return;
// // // //     }

// // // //     try {
// // // //       setAddingId(course.course_id);

// // // //       const token = await AsyncStorage.getItem("token");

// // // //       if (!token) {
// // // //         Alert.alert("Login Required", "Your login session has expired.");
// // // //         return;
// // // //       }

// // // //       const res = await fetch(`${BASE_URL}/Student/add-courses`, {
// // // //         method: "POST",
// // // //         headers: {
// // // //           "Content-Type": "application/json",
// // // //           Authorization: `Bearer ${token}`,
// // // //           Accept: "application/json",
// // // //         },
// // // //         body: JSON.stringify({
// // // //           courseIds: [course.course_id],
// // // //         }),
// // // //       });

// // // //       const data = await res.json();

// // // //       console.log("ADD COURSE RESPONSE:", data);

// // // //       if (res.ok) {
// // // //         setSelectedCourse(course);

// // // //         setContentTitle("");
// // // //         setContentDescription("");
// // // //         setSelectedFile(null);

// // // //         setShowCourses(false);
// // // //         setAvailableCourses([]);
// // // //         setSearchQuery("");

// // // //         setShowContentModal(true);

// // // //         await fetchMyCourses();
// // // //       } else {
// // // //         Alert.alert(
// // // //           "Error",
// // // //           data?.message || "Unable to add course."
// // // //         );
// // // //       }
// // // //     } catch (error) {
// // // //       console.log("ADD COURSE ERROR:", error);
// // // //       Alert.alert("Error", "Unable to connect to server.");
// // // //     } finally {
// // // //       setAddingId(null);
// // // //     }
// // // //   };

// // // //   // =====================================================
// // // //   // MIME TYPE
// // // //   // =====================================================

// // // //   const getMimeTypeFromFileName = (fileName) => {
// // // //     if (!fileName) return "application/octet-stream";

// // // //     const extension = fileName.split(".").pop()?.toLowerCase();

// // // //     switch (extension) {
// // // //       case "pdf":
// // // //         return "application/pdf";
// // // //       case "doc":
// // // //         return "application/msword";
// // // //       case "docx":
// // // //         return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
// // // //       case "jpg":
// // // //       case "jpeg":
// // // //         return "image/jpeg";
// // // //       case "png":
// // // //         return "image/png";
// // // //       default:
// // // //         return "application/octet-stream";
// // // //     }
// // // //   };

// // // //   // =====================================================
// // // //   // PICK COURSE CONTENT FILE
// // // //   // =====================================================

// // // //   const pickCourseContent = async () => {
// // // //     try {
// // // //       const results = await pick({
// // // //         type: [types.pdf, types.doc, types.docx, types.images],
// // // //         allowMultiSelection: false,
// // // //         allowVirtualFiles: false,
// // // //       });

// // // //       if (!results || results.length === 0) return;

// // // //       const file = results[0];

// // // //       if (!file.uri) {
// // // //         Alert.alert("File Error", "Selected file does not have a valid URI.");
// // // //         return;
// // // //       }

// // // //       const fileName = file.name || `course_content_${Date.now()}`;

// // // //       const copyResults = await keepLocalCopy({
// // // //         files: [
// // // //           {
// // // //             uri: file.uri,
// // // //             fileName,
// // // //           },
// // // //         ],
// // // //         destination: "cachesDirectory",
// // // //       });

// // // //       const copyResult = copyResults?.[0];

// // // //       if (!copyResult || copyResult.status !== "success") {
// // // //         Alert.alert(
// // // //           "File Error",
// // // //           copyResult?.copyError || "Unable to prepare selected file."
// // // //         );
// // // //         return;
// // // //       }

// // // //       const localUri = copyResult.localUri;

// // // //       if (!localUri) {
// // // //         Alert.alert("File Error", "Local file URI is missing.");
// // // //         return;
// // // //       }

// // // //       const preparedFile = {
// // // //         uri: localUri,
// // // //         name: fileName,
// // // //         type: file.type || getMimeTypeFromFileName(fileName),
// // // //         size: file.size || 0,
// // // //       };

// // // //       setSelectedFile(preparedFile);

// // // //       Alert.alert("File Selected", fileName);
// // // //     } catch (error) {
// // // //       if (
// // // //         isErrorWithCode(error) &&
// // // //         error.code === errorCodes.OPERATION_CANCELED
// // // //       ) {
// // // //         return;
// // // //       }

// // // //       console.log("FILE PICKER ERROR:", error);

// // // //       Alert.alert(
// // // //         "File Error",
// // // //         error?.message || "Unable to select file."
// // // //       );
// // // //     }
// // // //   };

// // // //   // =====================================================
// // // //   // UPLOAD COURSE CONTENT
// // // //   // =====================================================

// // // //   const uploadCourseContent = async () => {
// // // //     if (!selectedCourse?.course_id) {
// // // //       Alert.alert("Error", "Course information is missing.");
// // // //       return;
// // // //     }

// // // //     if (!contentTitle.trim()) {
// // // //       Alert.alert("Required", "Please enter Course Content title.");
// // // //       return;
// // // //     }

// // // //     if (!selectedFile?.uri) {
// // // //       Alert.alert(
// // // //         "Required",
// // // //         "Please select Course Content / Async Lesson Plan."
// // // //       );
// // // //       return;
// // // //     }

// // // //     const token = await AsyncStorage.getItem("token");

// // // //     if (!token) {
// // // //       Alert.alert(
// // // //         "Login Required",
// // // //         "Your login session has expired. Please login again."
// // // //       );
// // // //       return;
// // // //     }

// // // //     setUploadingContent(true);

// // // //     try {
// // // //       const uploadUrl = `${BASE_URL}/Student/upload-course-content`;

// // // //       const filePath = selectedFile.uri.startsWith("file://")
// // // //         ? selectedFile.uri.replace("file://", "")
// // // //         : selectedFile.uri;

// // // //       const response = await ReactNativeBlobUtil.fetch(
// // // //         "POST",
// // // //         uploadUrl,
// // // //         {
// // // //           Authorization: `Bearer ${token}`,
// // // //           Accept: "application/json",
// // // //           "Content-Type": "multipart/form-data",
// // // //         },
// // // //         [
// // // //           {
// // // //             name: "course_id",
// // // //             data: String(selectedCourse.course_id),
// // // //           },
// // // //           {
// // // //             name: "title",
// // // //             data: contentTitle.trim(),
// // // //           },
// // // //           {
// // // //             name: "description",
// // // //             data: contentDescription.trim(),
// // // //           },
// // // //           {
// // // //             name: "file",
// // // //             filename: selectedFile.name || "course_content.jpg",
// // // //             type: selectedFile.type || "image/jpeg",
// // // //             data: ReactNativeBlobUtil.wrap(filePath),
// // // //           },
// // // //         ]
// // // //       );

// // // //       const status = response.info().status;

// // // //       let data = {};

// // // //       try {
// // // //         data = response.data ? JSON.parse(response.data) : {};
// // // //       } catch (error) {
// // // //         console.log("UPLOAD JSON PARSE ERROR:", error);
// // // //       }

// // // //       console.log("UPLOAD STATUS:", status);
// // // //       console.log("UPLOAD RESPONSE:", data);

// // // //       if (status >= 200 && status < 300) {
// // // //         Alert.alert(
// // // //           "Success",
// // // //           data?.message || "Course content uploaded successfully.",
// // // //           [
// // // //             {
// // // //               text: "OK",
// // // //               onPress: async () => {
// // // //                 setShowContentModal(false);
// // // //                 setSelectedCourse(null);
// // // //                 setContentTitle("");
// // // //                 setContentDescription("");
// // // //                 setSelectedFile(null);

// // // //                 await fetchMyCourses();
// // // //               },
// // // //             },
// // // //           ]
// // // //         );
// // // //       } else {
// // // //         Alert.alert(
// // // //           "Upload Failed",
// // // //           data?.message ||
// // // //             data?.title ||
// // // //             data?.error ||
// // // //             response.data ||
// // // //             `Upload failed. HTTP ${status}`
// // // //         );
// // // //       }
// // // //     } catch (error) {
// // // //       console.log("BLOB UPLOAD ERROR:", error);

// // // //       Alert.alert(
// // // //         "Upload Error",
// // // //         error?.message || "Unable to upload course content."
// // // //       );
// // // //     } finally {
// // // //       setUploadingContent(false);
// // // //     }
// // // //   };

// // // //   // =====================================================
// // // //   // CLOSE UPLOAD MODAL
// // // //   // =====================================================

// // // //   const closeContentModal = () => {
// // // //     if (uploadingContent) return;

// // // //     Alert.alert(
// // // //       "Course Content Required",
// // // //       "Course Content is required for this course. Are you sure you want to close?",
// // // //       [
// // // //         {
// // // //           text: "Continue Uploading",
// // // //           style: "cancel",
// // // //         },
// // // //         {
// // // //           text: "Close",
// // // //           style: "destructive",
// // // //           onPress: () => {
// // // //             setShowContentModal(false);
// // // //             setSelectedCourse(null);
// // // //             setContentTitle("");
// // // //             setContentDescription("");
// // // //             setSelectedFile(null);
// // // //           },
// // // //         },
// // // //       ]
// // // //     );
// // // //   };

// // // //   // =====================================================
// // // //   // FILE NAME
// // // //   // =====================================================

// // // //   const getFileName = () => {
// // // //     return selectedFile?.name || "No file selected";
// // // //   };

// // // //   // =====================================================
// // // //   // FORMAT DATE
// // // //   // =====================================================

// // // //   const formatDate = (dateValue) => {
// // // //     if (!dateValue) return "Date not available";

// // // //     try {
// // // //       const date = new Date(dateValue);

// // // //       if (Number.isNaN(date.getTime())) {
// // // //         return String(dateValue);
// // // //       }

// // // //       return date.toLocaleDateString("en-GB", {
// // // //         day: "2-digit",
// // // //         month: "short",
// // // //         year: "numeric",
// // // //       });
// // // //     } catch {
// // // //       return String(dateValue);
// // // //     }
// // // //   };

// // // //   // =====================================================
// // // //   // FILE ICON
// // // //   // =====================================================

// // // //   const getFileIcon = (fileName) => {
// // // //     const name = String(fileName || "").toLowerCase();

// // // //     if (name.endsWith(".pdf")) return "picture-as-pdf";

// // // //     if (
// // // //       name.endsWith(".jpg") ||
// // // //       name.endsWith(".jpeg") ||
// // // //       name.endsWith(".png")
// // // //     ) {
// // // //       return "image";
// // // //     }

// // // //     if (name.endsWith(".doc") || name.endsWith(".docx")) {
// // // //       return "description";
// // // //     }

// // // //     return "insert-drive-file";
// // // //   };

// // // //   // =====================================================
// // // //   // RENDER COURSE CODES
// // // //   // =====================================================

// // // //   const renderCourseCodes = (course) => {
// // // //     const codes = getCourseCodes(course);

// // // //     if (codes.length === 0) {
// // // //       return (
// // // //         <Text style={styles.noCodesText}>
// // // //           No course code available
// // // //         </Text>
// // // //       );
// // // //     }

// // // //     return (
// // // //       <View style={styles.codesContainer}>
// // // //         {codes.map((code, index) => (
// // // //           <View
// // // //             key={code.course_code_id || index}
// // // //             style={styles.codeBox}
// // // //           >
// // // //             <View style={styles.codeHeader}>
// // // //               <Icon name="confirmation-number" size={14} color={PRIMARY} />
// // // //               <Text style={styles.courseCodeText}>
// // // //                 {code.course_code || "Code not available"}
// // // //               </Text>
// // // //             </View>

// // // //             {code.institute ? (
// // // //               <Text style={styles.codeDetail}>
// // // //                 Institute: {code.institute}
// // // //               </Text>
// // // //             ) : null}

// // // //             {code.program ? (
// // // //               <Text style={styles.codeDetail}>
// // // //                 Program: {code.program}
// // // //               </Text>
// // // //             ) : null}

// // // //             {code.description ? (
// // // //               <Text style={styles.codeDescription}>
// // // //                 {code.description}
// // // //               </Text>
// // // //             ) : null}
// // // //           </View>
// // // //         ))}
// // // //       </View>
// // // //     );
// // // //   };

// // // //   // =====================================================
// // // //   // UI
// // // //   // =====================================================

// // // //   return (
// // // //     <SafeAreaView style={styles.container}>
// // // //       <StatusBar backgroundColor="#FFFFFF" barStyle="dark-content" />

// // // //       {/* HEADER */}

// // // //       <View style={styles.header}>
// // // //         <TouchableOpacity
// // // //           style={styles.iconButton}
// // // //           activeOpacity={0.7}
// // // //           onPress={() => navigation.navigate("StudentDrawer")}
// // // //         >
// // // //           <Icon name="menu" size={24} color="#1E293B" />
// // // //         </TouchableOpacity>

// // // //         <View style={styles.headerCenter}>
// // // //           <Image
// // // //             source={require("../../../assets/images/logo.png")}
// // // //             style={styles.logoImage}
// // // //           />

// // // //           <Text style={styles.logoText}>House of Tutor</Text>
// // // //         </View>

// // // //         <View style={{ width: 40 }} />
// // // //       </View>

// // // //       {/* MAIN CONTENT */}

// // // //       <View style={styles.content}>
// // // //         {!showCourses ? (
// // // //           <>
// // // //             <View style={styles.sectionHeader}>
// // // //               <View>
// // // //                 <Text style={styles.pageTitle}>My Courses</Text>

// // // //                 <Text style={styles.pageSubtitle}>
// // // //                   {myCourses.length}{" "}
// // // //                   {myCourses.length === 1 ? "course" : "courses"} currently
// // // //                   enrolled
// // // //                 </Text>
// // // //               </View>
// // // //             </View>

// // // //             {loading ? (
// // // //               <View style={styles.loadingState}>
// // // //                 <ActivityIndicator size="large" color={PRIMARY} />
// // // //                 <Text style={styles.loadingText}>
// // // //                   Loading your courses...
// // // //                 </Text>
// // // //               </View>
// // // //             ) : (
// // // //               <ScrollView
// // // //                 showsVerticalScrollIndicator={false}
// // // //                 contentContainerStyle={styles.scrollContent}
// // // //               >
// // // //                 {myCourses.length > 0 ? (
// // // //                   myCourses.map((course, index) => (
// // // //                     <TouchableOpacity
// // // //                       key={course.course_id || index}
// // // //                       style={styles.courseCard}
// // // //                       activeOpacity={0.75}
// // // //                       onPress={() => fetchCourseContent(course)}
// // // //                     >
// // // //                       <View style={styles.courseIconBox}>
// // // //                         <Icon name="class" size={22} color={PRIMARY} />
// // // //                       </View>

// // // //                       <View style={styles.courseInfo}>
// // // //                         <Text style={styles.courseTitle}>
// // // //                           {course.course_name}
// // // //                         </Text>

// // // //                         <View style={styles.activeTag}>
// // // //                           <View style={styles.activeDot} />
// // // //                           <Text style={styles.activeTagText}>
// // // //                             Enrolled
// // // //                           </Text>
// // // //                         </View>

// // // //                         <Text style={styles.tapContentText}>
// // // //                           Tap to view course content
// // // //                         </Text>
// // // //                       </View>

// // // //                       <Icon name="chevron-right" size={24} color="#94A3B8" />
// // // //                     </TouchableOpacity>
// // // //                   ))
// // // //                 ) : (
// // // //                   <View style={styles.emptyCard}>
// // // //                     <View style={styles.emptyIconCircle}>
// // // //                       <Icon name="menu-book" size={36} color="#94A3B8" />
// // // //                     </View>

// // // //                     <Text style={styles.emptyTitle}>
// // // //                       No Courses Added Yet
// // // //                     </Text>

// // // //                     <Text style={styles.emptySubtitle}>
// // // //                       Tap the button below to browse available courses and
// // // //                       start learning.
// // // //                     </Text>
// // // //                   </View>
// // // //                 )}
// // // //               </ScrollView>
// // // //             )}

// // // //             <TouchableOpacity
// // // //               style={styles.floatingBtn}
// // // //               activeOpacity={0.85}
// // // //               onPress={openCourseCatalog}
// // // //             >
// // // //               <Icon name="add" size={28} color="#FFFFFF" />
// // // //               <Text style={styles.floatingBtnText}>Add Course</Text>
// // // //             </TouchableOpacity>
// // // //           </>
// // // //         ) : (
// // // //           /* COURSE CATALOG */

// // // //           <View style={styles.catalogContainer}>
// // // //             <View style={styles.catalogHeader}>
// // // //               <View>
// // // //                 <Text style={styles.pageTitle}>Course Catalog</Text>

// // // //                 <Text style={styles.pageSubtitle}>
// // // //                   Search by course name or course code
// // // //                 </Text>
// // // //               </View>

// // // //               <TouchableOpacity
// // // //                 style={styles.closeButton}
// // // //                 activeOpacity={0.7}
// // // //                 onPress={() => {
// // // //                   setShowCourses(false);
// // // //                   setSearchQuery("");
// // // //                   setAvailableCourses([]);
// // // //                 }}
// // // //               >
// // // //                 <Icon name="close" size={20} color="#64748B" />
// // // //               </TouchableOpacity>
// // // //             </View>

// // // //             {/* SEARCH INPUT */}

// // // //             <View style={styles.searchBox}>
// // // //               <Icon
// // // //                 name="search"
// // // //                 size={20}
// // // //                 color="#94A3B8"
// // // //                 style={styles.searchIcon}
// // // //               />

// // // //               <TextInput
// // // //                 style={styles.searchInput}
// // // //                 placeholder="Search course name or code (e.g. OOP, CS201)"
// // // //                 placeholderTextColor="#94A3B8"
// // // //                 value={searchQuery}
// // // //                 onChangeText={setSearchQuery}
// // // //                 autoCorrect={false}
// // // //                 returnKeyType="search"
// // // //               />

// // // //               {searchQuery.length > 0 && (
// // // //                 <TouchableOpacity onPress={() => setSearchQuery("")}>
// // // //                   <Icon name="cancel" size={18} color="#94A3B8" />
// // // //                 </TouchableOpacity>
// // // //               )}
// // // //             </View>

// // // //             <Text style={styles.searchHint}>
// // // //               Search supports partial course names and course codes.
// // // //             </Text>

// // // //             {loading ? (
// // // //               <View style={styles.loadingState}>
// // // //                 <ActivityIndicator size="large" color={PRIMARY} />
// // // //                 <Text style={styles.loadingText}>
// // // //                   Searching courses...
// // // //                 </Text>
// // // //               </View>
// // // //             ) : (
// // // //               <ScrollView
// // // //                 showsVerticalScrollIndicator={false}
// // // //                 contentContainerStyle={styles.scrollContent}
// // // //                 keyboardShouldPersistTaps="handled"
// // // //               >
// // // //                 {availableCourses.length > 0 ? (
// // // //                   <>
// // // //                     <Text style={styles.resultCount}>
// // // //                       {availableCourses.length}{" "}
// // // //                       {availableCourses.length === 1
// // // //                         ? "course found"
// // // //                         : "courses found"}
// // // //                     </Text>

// // // //                     {availableCourses.map((course, index) => (
// // // //                       <View
// // // //                         key={course.course_id || index}
// // // //                         style={styles.availableCard}
// // // //                       >
// // // //                         <View style={styles.availableCardTop}>
// // // //                           <View style={styles.availableIconBox}>
// // // //                             <Icon name="school" size={22} color="#0EA5E9" />
// // // //                           </View>

// // // //                           <View style={styles.courseInfo}>
// // // //                             <Text style={styles.courseTitle}>
// // // //                               {course.course_name}
// // // //                             </Text>

// // // //                             <Text style={styles.availableSubtext}>
// // // //                               Course Content required after adding
// // // //                             </Text>
// // // //                           </View>

// // // //                           <TouchableOpacity
// // // //                             style={styles.addBtn}
// // // //                             activeOpacity={0.8}
// // // //                             disabled={addingId === course.course_id}
// // // //                             onPress={() => addCourse(course)}
// // // //                           >
// // // //                             {addingId === course.course_id ? (
// // // //                               <ActivityIndicator
// // // //                                 size="small"
// // // //                                 color="#FFFFFF"
// // // //                               />
// // // //                             ) : (
// // // //                               <>
// // // //                                 <Icon name="add" size={16} color="#FFFFFF" />
// // // //                                 <Text style={styles.addBtnText}>Add</Text>
// // // //                               </>
// // // //                             )}
// // // //                           </TouchableOpacity>
// // // //                         </View>

// // // //                         {/* ALL ASSOCIATED COURSE CODES */}

// // // //                         {renderCourseCodes(course)}
// // // //                       </View>
// // // //                     ))}
// // // //                   </>
// // // //                 ) : (
// // // //                   <View style={styles.emptyCard}>
// // // //                     <View style={styles.emptyIconCircle}>
// // // //                       <Icon name="search-off" size={36} color="#94A3B8" />
// // // //                     </View>

// // // //                     <Text style={styles.emptyTitle}>
// // // //                       No Courses Found
// // // //                     </Text>

// // // //                     <Text style={styles.emptySubtitle}>
// // // //                       {searchQuery.trim()
// // // //                         ? `No courses found for "${searchQuery}". Try another course name or code.`
// // // //                         : "There are no additional courses available at this time."}
// // // //                     </Text>
// // // //                   </View>
// // // //                 )}
// // // //               </ScrollView>
// // // //             )}
// // // //           </View>
// // // //         )}
// // // //       </View>

// // // //       {/* =====================================================
// // // //           UPLOAD COURSE CONTENT MODAL
// // // //       ===================================================== */}

// // // //       <Modal
// // // //         visible={showContentModal}
// // // //         animationType="slide"
// // // //         transparent
// // // //         onRequestClose={closeContentModal}
// // // //       >
// // // //         <View style={styles.modalOverlay}>
// // // //           <View style={styles.modalContainer}>
// // // //             <View style={styles.modalHeader}>
// // // //               <View style={styles.modalTitleArea}>
// // // //                 <Text style={styles.modalTitle}>Course Content</Text>
// // // //                 <Text style={styles.modalSubtitle}>
// // // //                   Upload async lesson plan
// // // //                 </Text>
// // // //               </View>

// // // //               <TouchableOpacity
// // // //                 style={styles.modalCloseButton}
// // // //                 disabled={uploadingContent}
// // // //                 onPress={closeContentModal}
// // // //               >
// // // //                 <Icon name="close" size={22} color="#64748B" />
// // // //               </TouchableOpacity>
// // // //             </View>

// // // //             <ScrollView
// // // //               showsVerticalScrollIndicator={false}
// // // //               contentContainerStyle={styles.modalScrollContent}
// // // //               keyboardShouldPersistTaps="handled"
// // // //             >
// // // //               <View style={styles.selectedCourseBox}>
// // // //                 <View style={styles.selectedCourseIcon}>
// // // //                   <Icon name="school" size={22} color={PRIMARY} />
// // // //                 </View>

// // // //                 <View style={styles.selectedCourseInfo}>
// // // //                   <Text style={styles.selectedCourseLabel}>
// // // //                     Selected Course
// // // //                   </Text>

// // // //                   <Text style={styles.selectedCourseName}>
// // // //                     {selectedCourse?.course_name}
// // // //                   </Text>
// // // //                 </View>
// // // //               </View>

// // // //               <View style={styles.requiredMessage}>
// // // //                 <Icon name="info-outline" size={20} color="#0284C7" />

// // // //                 <Text style={styles.requiredMessageText}>
// // // //                   Course Content / Async Lesson Plan is required for this
// // // //                   course.
// // // //                 </Text>
// // // //               </View>

// // // //               <Text style={styles.inputLabel}>Content Title *</Text>

// // // //               <TextInput
// // // //                 style={styles.textInput}
// // // //                 placeholder="e.g. Mathematics Lesson Plan"
// // // //                 placeholderTextColor="#94A3B8"
// // // //                 value={contentTitle}
// // // //                 onChangeText={setContentTitle}
// // // //               />

// // // //               <Text style={styles.inputLabel}>Description</Text>

// // // //               <TextInput
// // // //                 style={[styles.textInput, styles.descriptionInput]}
// // // //                 placeholder="Enter a short description..."
// // // //                 placeholderTextColor="#94A3B8"
// // // //                 value={contentDescription}
// // // //                 onChangeText={setContentDescription}
// // // //                 multiline
// // // //                 numberOfLines={4}
// // // //                 textAlignVertical="top"
// // // //               />

// // // //               <Text style={styles.inputLabel}>Course Content File *</Text>

// // // //               <TouchableOpacity
// // // //                 style={styles.filePickerButton}
// // // //                 activeOpacity={0.8}
// // // //                 onPress={pickCourseContent}
// // // //                 disabled={uploadingContent}
// // // //               >
// // // //                 <View style={styles.fileIconBox}>
// // // //                   <Icon name="cloud-upload" size={24} color={PRIMARY} />
// // // //                 </View>

// // // //                 <View style={styles.filePickerInfo}>
// // // //                   <Text style={styles.filePickerTitle}>
// // // //                     {selectedFile ? "File Selected" : "Select Course Content"}
// // // //                   </Text>

// // // //                   <Text
// // // //                     style={styles.filePickerSubtitle}
// // // //                     numberOfLines={2}
// // // //                   >
// // // //                     {getFileName()}
// // // //                   </Text>
// // // //                 </View>

// // // //                 <Icon name="attach-file" size={22} color="#64748B" />
// // // //               </TouchableOpacity>

// // // //               <Text style={styles.allowedFilesText}>
// // // //                 Allowed: PDF, DOC, DOCX, JPG, JPEG, PNG
// // // //               </Text>

// // // //               <TouchableOpacity
// // // //                 style={[
// // // //                   styles.uploadButton,
// // // //                   uploadingContent && styles.disabledButton,
// // // //                 ]}
// // // //                 activeOpacity={0.85}
// // // //                 disabled={uploadingContent}
// // // //                 onPress={uploadCourseContent}
// // // //               >
// // // //                 {uploadingContent ? (
// // // //                   <>
// // // //                     <ActivityIndicator size="small" color="#FFFFFF" />
// // // //                     <Text style={styles.uploadButtonText}>Uploading...</Text>
// // // //                   </>
// // // //                 ) : (
// // // //                   <>
// // // //                     <Icon name="cloud-upload" size={20} color="#FFFFFF" />
// // // //                     <Text style={styles.uploadButtonText}>
// // // //                       Upload Course Content
// // // //                     </Text>
// // // //                   </>
// // // //                 )}
// // // //               </TouchableOpacity>

// // // //               <TouchableOpacity
// // // //                 style={styles.cancelButton}
// // // //                 disabled={uploadingContent}
// // // //                 onPress={closeContentModal}
// // // //               >
// // // //                 <Text style={styles.cancelButtonText}>Cancel</Text>
// // // //               </TouchableOpacity>
// // // //             </ScrollView>
// // // //           </View>
// // // //         </View>
// // // //       </Modal>

// // // //       {/* =====================================================
// // // //           VIEW COURSE CONTENT MODAL
// // // //       ===================================================== */}

// // // //       <Modal
// // // //         visible={showCourseContentModal}
// // // //         animationType="slide"
// // // //         transparent
// // // //         onRequestClose={closeCourseContentModal}
// // // //       >
// // // //         <View style={styles.modalOverlay}>
// // // //           <View style={styles.contentModalContainer}>
// // // //             <View style={styles.modalHeader}>
// // // //               <View style={styles.modalTitleArea}>
// // // //                 <Text style={styles.modalTitle}>Course Content</Text>

// // // //                 <Text style={styles.modalSubtitle}>
// // // //                   {selectedContentCourse?.course_name}
// // // //                 </Text>
// // // //               </View>

// // // //               <TouchableOpacity
// // // //                 style={styles.modalCloseButton}
// // // //                 onPress={closeCourseContentModal}
// // // //                 disabled={loadingCourseContent}
// // // //               >
// // // //                 <Icon name="close" size={22} color="#64748B" />
// // // //               </TouchableOpacity>
// // // //             </View>

// // // //             {loadingCourseContent ? (
// // // //               <View style={styles.contentLoading}>
// // // //                 <ActivityIndicator size="large" color={PRIMARY} />
// // // //                 <Text style={styles.loadingText}>
// // // //                   Loading course content...
// // // //                 </Text>
// // // //               </View>
// // // //             ) : (
// // // //               <ScrollView
// // // //                 showsVerticalScrollIndicator={false}
// // // //                 contentContainerStyle={styles.contentList}
// // // //               >
// // // //                 {courseContent.length > 0 ? (
// // // //                   <>
// // // //                     <View style={styles.contentCountBox}>
// // // //                       <Icon name="library-books" size={20} color={PRIMARY} />

// // // //                       <Text style={styles.contentCountText}>
// // // //                         {courseContent.length}{" "}
// // // //                         {courseContent.length === 1 ? "content" : "contents"}{" "}
// // // //                         uploaded
// // // //                       </Text>
// // // //                     </View>

// // // //                     {courseContent.map((item, index) => (
// // // //                       <View
// // // //                         key={item.content_id || index}
// // // //                         style={styles.contentCard}
// // // //                       >
// // // //                         <View style={styles.contentFileIcon}>
// // // //                           <Icon
// // // //                             name={getFileIcon(item.file_name)}
// // // //                             size={26}
// // // //                             color={PRIMARY}
// // // //                           />
// // // //                         </View>

// // // //                         <View style={styles.contentInfo}>
// // // //                           <Text style={styles.contentTitle}>
// // // //                             {item.title}
// // // //                           </Text>

// // // //                           {item.description ? (
// // // //                             <Text style={styles.contentDescription}>
// // // //                               {item.description}
// // // //                             </Text>
// // // //                           ) : null}

// // // //                           <View style={styles.fileNameRow}>
// // // //                             <Icon name="attach-file" size={14} color="#64748B" />

// // // //                             <Text
// // // //                               style={styles.contentFileName}
// // // //                               numberOfLines={2}
// // // //                             >
// // // //                               {item.file_name || "Course content file"}
// // // //                             </Text>
// // // //                           </View>

// // // //                           <View style={styles.dateRow}>
// // // //                             <Icon
// // // //                               name="calendar-today"
// // // //                               size={13}
// // // //                               color="#94A3B8"
// // // //                             />

// // // //                             <Text style={styles.contentDate}>
// // // //                               Uploaded: {formatDate(item.uploaded_date)}
// // // //                             </Text>
// // // //                           </View>
// // // //                         </View>

// // // //                         <TouchableOpacity
// // // //                           style={styles.openFileButton}
// // // //                           activeOpacity={0.8}
// // // //                           onPress={() => openCourseContentFile(item)}
// // // //                         >
// // // //                           <Icon name="open-in-new" size={18} color="#FFFFFF" />
// // // //                           <Text style={styles.openFileText}>Open</Text>
// // // //                         </TouchableOpacity>
// // // //                       </View>
// // // //                     ))}
// // // //                   </>
// // // //                 ) : (
// // // //                   <View style={styles.noContentBox}>
// // // //                     <View style={styles.noContentIcon}>
// // // //                       <Icon name="folder-open" size={40} color="#94A3B8" />
// // // //                     </View>

// // // //                     <Text style={styles.noContentTitle}>
// // // //                       No Course Content
// // // //                     </Text>

// // // //                     <Text style={styles.noContentText}>
// // // //                       No course content or async lesson plan has been uploaded
// // // //                       for this course yet.
// // // //                     </Text>
// // // //                   </View>
// // // //                 )}
// // // //               </ScrollView>
// // // //             )}

// // // //             <TouchableOpacity
// // // //               style={styles.contentCloseButton}
// // // //               onPress={closeCourseContentModal}
// // // //               disabled={loadingCourseContent}
// // // //             >
// // // //               <Text style={styles.contentCloseButtonText}>Close</Text>
// // // //             </TouchableOpacity>
// // // //           </View>
// // // //         </View>
// // // //       </Modal>

// // // //       {/* BOTTOM NAVIGATION */}

// // // //       <View style={styles.bottomNav}>
// // // //         <TouchableOpacity
// // // //           style={styles.navItem}
// // // //           activeOpacity={0.7}
// // // //           onPress={() => navigation.navigate("StudentHome")}
// // // //         >
// // // //           <Icon name="calendar-today" size={22} color="#94A3B8" />
// // // //           <Text style={styles.navText}>Schedule</Text>
// // // //         </TouchableOpacity>

// // // //         <TouchableOpacity style={styles.navItem} activeOpacity={0.7}>
// // // //           <View style={styles.activeNavIndicator}>
// // // //             <Icon name="library-add" size={22} color={PRIMARY} />
// // // //             <Text style={styles.navTextActive}>Add Courses</Text>
// // // //           </View>
// // // //         </TouchableOpacity>

// // // //         <TouchableOpacity
// // // //           style={styles.navItem}
// // // //           activeOpacity={0.7}
// // // //           onPress={() => navigation.navigate("StudentCourses")}
// // // //         >
// // // //           <Icon name="menu-book" size={22} color="#94A3B8" />
// // // //           <Text style={styles.navText}>Courses</Text>
// // // //         </TouchableOpacity>

// // // //         <TouchableOpacity
// // // //           style={styles.navItem}
// // // //           activeOpacity={0.7}
// // // //           onPress={() => navigation.navigate("StudentAllClasses")}
// // // //         >
// // // //           <Icon name="school" size={22} color="#94A3B8" />
// // // //           <Text style={styles.navText}>Classes</Text>
// // // //         </TouchableOpacity>
// // // //       </View>
// // // //     </SafeAreaView>
// // // //   );
// // // // };

// // // // export default StudentAddCourses;

// // // // // =====================================================
// // // // // STYLES
// // // // // =====================================================

// // // // const styles = StyleSheet.create({
// // // //   container: {
// // // //     flex: 1,
// // // //     backgroundColor: "#F8FAFC",
// // // //   },

// // // //   header: {
// // // //     height: 60,
// // // //     backgroundColor: "#FFFFFF",
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     justifyContent: "space-between",
// // // //     paddingHorizontal: 16,
// // // //     borderBottomWidth: 1,
// // // //     borderBottomColor: "#F1F5F9",
// // // //   },

// // // //   iconButton: {
// // // //     width: 40,
// // // //     height: 40,
// // // //     borderRadius: 10,
// // // //     backgroundColor: "#F8FAFC",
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
// // // //     resizeMode: "contain",
// // // //     marginRight: 8,
// // // //   },

// // // //   logoText: {
// // // //     fontSize: 16,
// // // //     fontWeight: "700",
// // // //     color: PRIMARY,
// // // //     letterSpacing: -0.3,
// // // //   },

// // // //   content: {
// // // //     flex: 1,
// // // //     paddingHorizontal: 20,
// // // //     paddingTop: 20,
// // // //   },

// // // //   sectionHeader: {
// // // //     flexDirection: "row",
// // // //     justifyContent: "space-between",
// // // //     alignItems: "center",
// // // //     marginBottom: 16,
// // // //   },

// // // //   pageTitle: {
// // // //     fontSize: 22,
// // // //     fontWeight: "800",
// // // //     color: "#0F172A",
// // // //     letterSpacing: -0.5,
// // // //   },

// // // //   pageSubtitle: {
// // // //     fontSize: 13,
// // // //     color: "#64748B",
// // // //     marginTop: 2,
// // // //   },

// // // //   scrollContent: {
// // // //     paddingBottom: 120,
// // // //   },

// // // //   loadingState: {
// // // //     flex: 1,
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //     marginTop: 60,
// // // //   },

// // // //   loadingText: {
// // // //     marginTop: 12,
// // // //     fontSize: 14,
// // // //     color: "#64748B",
// // // //     fontWeight: "500",
// // // //   },

// // // //   courseCard: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     backgroundColor: "#FFFFFF",
// // // //     borderRadius: 14,
// // // //     padding: 16,
// // // //     marginBottom: 12,
// // // //     borderWidth: 1,
// // // //     borderColor: "#E2E8F0",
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

// // // //   courseIconBox: {
// // // //     width: 44,
// // // //     height: 44,
// // // //     borderRadius: 12,
// // // //     backgroundColor: "#EEF2FF",
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //     marginRight: 14,
// // // //   },

// // // //   courseInfo: {
// // // //     flex: 1,
// // // //   },

// // // //   courseTitle: {
// // // //     fontSize: 15,
// // // //     fontWeight: "700",
// // // //     color: "#1E293B",
// // // //   },

// // // //   activeTag: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     marginTop: 4,
// // // //   },

// // // //   activeDot: {
// // // //     width: 6,
// // // //     height: 6,
// // // //     borderRadius: 3,
// // // //     backgroundColor: "#10B981",
// // // //     marginRight: 6,
// // // //   },

// // // //   activeTagText: {
// // // //     fontSize: 12,
// // // //     fontWeight: "600",
// // // //     color: "#10B981",
// // // //   },

// // // //   tapContentText: {
// // // //     fontSize: 11,
// // // //     color: "#64748B",
// // // //     marginTop: 5,
// // // //   },

// // // //   catalogContainer: {
// // // //     flex: 1,
// // // //   },

// // // //   catalogHeader: {
// // // //     flexDirection: "row",
// // // //     justifyContent: "space-between",
// // // //     alignItems: "flex-start",
// // // //     marginBottom: 16,
// // // //   },

// // // //   closeButton: {
// // // //     width: 36,
// // // //     height: 36,
// // // //     borderRadius: 18,
// // // //     backgroundColor: "#E2E8F0",
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //   },

// // // //   searchBox: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     backgroundColor: "#FFFFFF",
// // // //     borderWidth: 1,
// // // //     borderColor: "#E2E8F0",
// // // //     borderRadius: 12,
// // // //     paddingHorizontal: 12,
// // // //     height: 48,
// // // //     marginBottom: 5,
// // // //   },

// // // //   searchIcon: {
// // // //     marginRight: 8,
// // // //   },

// // // //   searchInput: {
// // // //     flex: 1,
// // // //     fontSize: 14,
// // // //     color: "#0F172A",
// // // //   },

// // // //   searchHint: {
// // // //     color: "#94A3B8",
// // // //     fontSize: 11,
// // // //     marginBottom: 12,
// // // //   },

// // // //   resultCount: {
// // // //     fontSize: 12,
// // // //     fontWeight: "700",
// // // //     color: "#64748B",
// // // //     marginBottom: 10,
// // // //   },

// // // //   availableCard: {
// // // //     backgroundColor: "#FFFFFF",
// // // //     borderRadius: 14,
// // // //     padding: 14,
// // // //     marginBottom: 12,
// // // //     borderWidth: 1,
// // // //     borderColor: "#E2E8F0",
// // // //   },

// // // //   availableCardTop: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //   },

// // // //   availableIconBox: {
// // // //     width: 42,
// // // //     height: 42,
// // // //     borderRadius: 12,
// // // //     backgroundColor: "#F0F9FF",
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //     marginRight: 12,
// // // //   },

// // // //   availableSubtext: {
// // // //     fontSize: 12,
// // // //     color: "#64748B",
// // // //     marginTop: 3,
// // // //   },

// // // //   addBtn: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     backgroundColor: PRIMARY,
// // // //     paddingHorizontal: 14,
// // // //     paddingVertical: 8,
// // // //     borderRadius: 8,
// // // //     minWidth: 70,
// // // //     justifyContent: "center",
// // // //   },

// // // //   addBtnText: {
// // // //     color: "#FFFFFF",
// // // //     fontSize: 13,
// // // //     fontWeight: "700",
// // // //     marginLeft: 2,
// // // //   },

// // // //   codesContainer: {
// // // //     marginTop: 12,
// // // //     borderTopWidth: 1,
// // // //     borderTopColor: "#F1F5F9",
// // // //     paddingTop: 10,
// // // //   },

// // // //   codeBox: {
// // // //     backgroundColor: "#F8FAFC",
// // // //     borderRadius: 9,
// // // //     padding: 10,
// // // //     marginBottom: 7,
// // // //     borderWidth: 1,
// // // //     borderColor: "#E2E8F0",
// // // //   },

// // // //   codeHeader: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //   },

// // // //   courseCodeText: {
// // // //     fontSize: 13,
// // // //     fontWeight: "800",
// // // //     color: PRIMARY,
// // // //     marginLeft: 6,
// // // //   },

// // // //   codeDetail: {
// // // //     fontSize: 11,
// // // //     color: "#64748B",
// // // //     marginTop: 4,
// // // //   },

// // // //   codeDescription: {
// // // //     fontSize: 11,
// // // //     color: "#64748B",
// // // //     marginTop: 5,
// // // //     lineHeight: 16,
// // // //   },

// // // //   noCodesText: {
// // // //     fontSize: 11,
// // // //     color: "#94A3B8",
// // // //     marginTop: 10,
// // // //   },

// // // //   emptyCard: {
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //     paddingVertical: 48,
// // // //     paddingHorizontal: 24,
// // // //     backgroundColor: "#FFFFFF",
// // // //     borderRadius: 16,
// // // //     borderWidth: 1,
// // // //     borderColor: "#E2E8F0",
// // // //     marginTop: 10,
// // // //   },

// // // //   emptyIconCircle: {
// // // //     width: 64,
// // // //     height: 64,
// // // //     borderRadius: 32,
// // // //     backgroundColor: "#F1F5F9",
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //     marginBottom: 14,
// // // //   },

// // // //   emptyTitle: {
// // // //     fontSize: 16,
// // // //     fontWeight: "700",
// // // //     color: "#1E293B",
// // // //   },

// // // //   emptySubtitle: {
// // // //     fontSize: 13,
// // // //     color: "#64748B",
// // // //     textAlign: "center",
// // // //     marginTop: 6,
// // // //     lineHeight: 18,
// // // //   },

// // // //   floatingBtn: {
// // // //     position: "absolute",
// // // //     right: 20,
// // // //     bottom: 80,
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     backgroundColor: PRIMARY,
// // // //     paddingHorizontal: 20,
// // // //     paddingVertical: 14,
// // // //     borderRadius: 30,
// // // //     ...Platform.select({
// // // //       ios: {
// // // //         shadowColor: PRIMARY,
// // // //         shadowOffset: { width: 0, height: 6 },
// // // //         shadowOpacity: 0.35,
// // // //         shadowRadius: 10,
// // // //       },
// // // //       android: {
// // // //         elevation: 8,
// // // //       },
// // // //     }),
// // // //   },

// // // //   floatingBtnText: {
// // // //     color: "#FFFFFF",
// // // //     fontWeight: "700",
// // // //     fontSize: 14,
// // // //     marginLeft: 6,
// // // //   },

// // // //   modalOverlay: {
// // // //     flex: 1,
// // // //     backgroundColor: "rgba(15, 23, 42, 0.55)",
// // // //     justifyContent: "flex-end",
// // // //   },

// // // //   modalContainer: {
// // // //     backgroundColor: "#FFFFFF",
// // // //     borderTopLeftRadius: 24,
// // // //     borderTopRightRadius: 24,
// // // //     maxHeight: "92%",
// // // //     paddingTop: 8,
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

// // // //   modalTitleArea: {
// // // //     flex: 1,
// // // //   },

// // // //   modalTitle: {
// // // //     fontSize: 20,
// // // //     fontWeight: "800",
// // // //     color: "#0F172A",
// // // //   },

// // // //   modalSubtitle: {
// // // //     fontSize: 13,
// // // //     color: "#64748B",
// // // //     marginTop: 3,
// // // //   },

// // // //   modalCloseButton: {
// // // //     width: 38,
// // // //     height: 38,
// // // //     borderRadius: 19,
// // // //     backgroundColor: "#F1F5F9",
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //   },

// // // //   modalScrollContent: {
// // // //     padding: 20,
// // // //     paddingBottom: 40,
// // // //   },

// // // //   selectedCourseBox: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     backgroundColor: "#F8FAFC",
// // // //     borderRadius: 14,
// // // //     padding: 14,
// // // //     borderWidth: 1,
// // // //     borderColor: "#E2E8F0",
// // // //     marginBottom: 14,
// // // //   },

// // // //   selectedCourseIcon: {
// // // //     width: 44,
// // // //     height: 44,
// // // //     borderRadius: 12,
// // // //     backgroundColor: "#EEF2FF",
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //     marginRight: 12,
// // // //   },

// // // //   selectedCourseInfo: {
// // // //     flex: 1,
// // // //   },

// // // //   selectedCourseLabel: {
// // // //     fontSize: 11,
// // // //     color: "#64748B",
// // // //     fontWeight: "600",
// // // //     marginBottom: 3,
// // // //   },

// // // //   selectedCourseName: {
// // // //     fontSize: 16,
// // // //     color: "#0F172A",
// // // //     fontWeight: "800",
// // // //   },

// // // //   requiredMessage: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     backgroundColor: "#F0F9FF",
// // // //     borderWidth: 1,
// // // //     borderColor: "#BAE6FD",
// // // //     borderRadius: 12,
// // // //     padding: 12,
// // // //     marginBottom: 18,
// // // //   },

// // // //   requiredMessageText: {
// // // //     flex: 1,
// // // //     fontSize: 12,
// // // //     color: "#0369A1",
// // // //     marginLeft: 8,
// // // //     lineHeight: 18,
// // // //     fontWeight: "500",
// // // //   },

// // // //   inputLabel: {
// // // //     fontSize: 13,
// // // //     fontWeight: "700",
// // // //     color: "#334155",
// // // //     marginBottom: 7,
// // // //     marginTop: 4,
// // // //   },

// // // //   textInput: {
// // // //     height: 48,
// // // //     borderWidth: 1,
// // // //     borderColor: "#CBD5E1",
// // // //     borderRadius: 10,
// // // //     paddingHorizontal: 14,
// // // //     fontSize: 14,
// // // //     color: "#0F172A",
// // // //     backgroundColor: "#FFFFFF",
// // // //     marginBottom: 14,
// // // //   },

// // // //   descriptionInput: {
// // // //     height: 100,
// // // //     paddingTop: 12,
// // // //   },

// // // //   filePickerButton: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     backgroundColor: "#F8FAFC",
// // // //     borderWidth: 1,
// // // //     borderColor: "#CBD5E1",
// // // //     borderStyle: "dashed",
// // // //     borderRadius: 12,
// // // //     padding: 12,
// // // //     minHeight: 70,
// // // //   },

// // // //   fileIconBox: {
// // // //     width: 44,
// // // //     height: 44,
// // // //     borderRadius: 10,
// // // //     backgroundColor: "#EEF2FF",
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //     marginRight: 12,
// // // //   },

// // // //   filePickerInfo: {
// // // //     flex: 1,
// // // //   },

// // // //   filePickerTitle: {
// // // //     fontSize: 14,
// // // //     fontWeight: "700",
// // // //     color: "#1E293B",
// // // //   },

// // // //   filePickerSubtitle: {
// // // //     fontSize: 12,
// // // //     color: "#64748B",
// // // //     marginTop: 3,
// // // //   },

// // // //   allowedFilesText: {
// // // //     fontSize: 11,
// // // //     color: "#94A3B8",
// // // //     marginTop: 7,
// // // //     marginBottom: 20,
// // // //   },

// // // //   uploadButton: {
// // // //     height: 50,
// // // //     borderRadius: 12,
// // // //     backgroundColor: PRIMARY,
// // // //     flexDirection: "row",
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //   },

// // // //   disabledButton: {
// // // //     opacity: 0.7,
// // // //   },

// // // //   uploadButtonText: {
// // // //     color: "#FFFFFF",
// // // //     fontSize: 14,
// // // //     fontWeight: "800",
// // // //     marginLeft: 8,
// // // //   },

// // // //   cancelButton: {
// // // //     height: 48,
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //     marginTop: 8,
// // // //   },

// // // //   cancelButtonText: {
// // // //     fontSize: 14,
// // // //     fontWeight: "700",
// // // //     color: "#64748B",
// // // //   },

// // // //   contentModalContainer: {
// // // //     backgroundColor: "#FFFFFF",
// // // //     borderTopLeftRadius: 24,
// // // //     borderTopRightRadius: 24,
// // // //     maxHeight: "90%",
// // // //     minHeight: "55%",
// // // //   },

// // // //   contentLoading: {
// // // //     flex: 1,
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //     minHeight: 300,
// // // //   },

// // // //   contentList: {
// // // //     padding: 20,
// // // //     paddingBottom: 100,
// // // //   },

// // // //   contentCountBox: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     backgroundColor: "#EEF2FF",
// // // //     borderRadius: 12,
// // // //     paddingHorizontal: 14,
// // // //     paddingVertical: 11,
// // // //     marginBottom: 14,
// // // //   },

// // // //   contentCountText: {
// // // //     fontSize: 13,
// // // //     fontWeight: "700",
// // // //     color: PRIMARY,
// // // //     marginLeft: 8,
// // // //   },

// // // //   contentCard: {
// // // //     backgroundColor: "#FFFFFF",
// // // //     borderWidth: 1,
// // // //     borderColor: "#E2E8F0",
// // // //     borderRadius: 16,
// // // //     padding: 14,
// // // //     marginBottom: 12,
// // // //   },

// // // //   contentFileIcon: {
// // // //     width: 48,
// // // //     height: 48,
// // // //     borderRadius: 12,
// // // //     backgroundColor: "#EEF2FF",
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //     marginBottom: 10,
// // // //   },

// // // //   contentInfo: {
// // // //     width: "100%",
// // // //   },

// // // //   contentTitle: {
// // // //     fontSize: 16,
// // // //     fontWeight: "800",
// // // //     color: "#0F172A",
// // // //     marginBottom: 6,
// // // //   },

// // // //   contentDescription: {
// // // //     fontSize: 13,
// // // //     color: "#64748B",
// // // //     lineHeight: 19,
// // // //     marginBottom: 9,
// // // //   },

// // // //   fileNameRow: {
// // // //     flexDirection: "row",
// // // //     alignItems: "flex-start",
// // // //     marginTop: 3,
// // // //   },

// // // //   contentFileName: {
// // // //     flex: 1,
// // // //     fontSize: 12,
// // // //     color: "#475569",
// // // //     marginLeft: 5,
// // // //   },

// // // //   dateRow: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     marginTop: 7,
// // // //   },

// // // //   contentDate: {
// // // //     fontSize: 11,
// // // //     color: "#94A3B8",
// // // //     marginLeft: 5,
// // // //   },

// // // //   openFileButton: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //     backgroundColor: PRIMARY,
// // // //     borderRadius: 10,
// // // //     paddingVertical: 11,
// // // //     marginTop: 12,
// // // //   },

// // // //   openFileText: {
// // // //     color: "#FFFFFF",
// // // //     fontSize: 13,
// // // //     fontWeight: "800",
// // // //     marginLeft: 6,
// // // //   },

// // // //   noContentBox: {
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //     paddingHorizontal: 25,
// // // //     paddingVertical: 55,
// // // //   },

// // // //   noContentIcon: {
// // // //     width: 76,
// // // //     height: 76,
// // // //     borderRadius: 38,
// // // //     backgroundColor: "#F1F5F9",
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //     marginBottom: 16,
// // // //   },

// // // //   noContentTitle: {
// // // //     fontSize: 18,
// // // //     fontWeight: "800",
// // // //     color: "#1E293B",
// // // //   },

// // // //   noContentText: {
// // // //     fontSize: 13,
// // // //     color: "#64748B",
// // // //     textAlign: "center",
// // // //     lineHeight: 19,
// // // //     marginTop: 7,
// // // //   },

// // // //   contentCloseButton: {
// // // //     position: "absolute",
// // // //     bottom: 15,
// // // //     left: 20,
// // // //     right: 20,
// // // //     height: 48,
// // // //     borderRadius: 12,
// // // //     backgroundColor: "#F1F5F9",
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //   },

// // // //   contentCloseButtonText: {
// // // //     fontSize: 14,
// // // //     fontWeight: "800",
// // // //     color: "#475569",
// // // //   },

// // // //   bottomNav: {
// // // //     flexDirection: "row",
// // // //     justifyContent: "space-around",
// // // //     alignItems: "center",
// // // //     height: 64,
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
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //   },

// // // //   activeNavIndicator: {
// // // //     alignItems: "center",
// // // //   },

// // // //   navText: {
// // // //     fontSize: 11,
// // // //     color: "#94A3B8",
// // // //     fontWeight: "500",
// // // //     marginTop: 3,
// // // //   },

// // // //   navTextActive: {
// // // //     fontSize: 11,
// // // //     color: PRIMARY,
// // // //     fontWeight: "700",
// // // //     marginTop: 3,
// // // //   },
// // // // });