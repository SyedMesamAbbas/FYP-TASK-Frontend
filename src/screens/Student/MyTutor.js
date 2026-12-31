import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Modal,
  TextInput,
  Image,
  SafeAreaView,
  StatusBar,
  Platform,
  KeyboardAvoidingView,
  ScrollView,
} from "react-native";
import MaterialIcons from "react-native-vector-icons/MaterialIcons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {BASE_URL, apiFetch} from "../../config/api";
import {RecommendModal} from "../../components/Recommendations";
import { StudentRestrictionCards } from "../../components/CourseRestrictionCards";

const MyTutor = ({ navigation }) => {
  const [tutors, setTutors] = useState([]);
  const [loading, setLoading] = useState(true);

  const [feedbackVisible, setFeedbackVisible] = useState(false);
  const [selectedTutor, setSelectedTutor] = useState(null);

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [recommending, setRecommending] = useState(null);

  // ---- Grade state ----
  const [gradeVisible, setGradeVisible] = useState(false);
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [grade, setGrade] = useState("");
  const [savingGrade, setSavingGrade] = useState(false);

  useEffect(() => {
    loadTutors();
  }, []);

  const getToken = async () => {
    return await AsyncStorage.getItem("token");
  };

  const loadTutors = async () => {
    try {
      setLoading(true);
      const token = await getToken();

      const response = await apiFetch(`${BASE_URL}/Student/my-tutors`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      });

      const data = await response.json();

      if (response.ok) {
        setTutors(data);
      } else {
        Alert.alert("Error", data.message || "Failed to load tutors");
      }
    } catch (error) {
      console.log(error);
      Alert.alert("Error", "Network Error");
    } finally {
      setLoading(false);
    }
  };

  const openFeedbackModal = (item) => {
    setSelectedTutor(item);
    setRating(5);
    setComment("");
    setFeedbackVisible(true);
  };

  const submitFeedback = async () => {
    if (!selectedTutor) return;

    if (!comment.trim()) {
      Alert.alert("Comment required", "Please write a comment.");
      return;
    }

    try {
      setSubmitting(true);
      const token = await getToken();

      const response = await apiFetch(`${BASE_URL}/Student/give-feedback`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          tutorId: selectedTutor.tutorId,
          courseId: selectedTutor.courseId,
          rating: rating,
          comment: comment,
        }),
      });

      const data = await response.json();

      if (response.ok) {
        Alert.alert("Success", "Feedback submitted successfully");
        setFeedbackVisible(false);
        loadTutors();
      } else {
        Alert.alert("Error", data.message || "Failed");
      }
    } catch (error) {
      console.log(error);
      Alert.alert("Error", "Network Error");
    } finally {
      setSubmitting(false);
    }
  };

  // ---- Grade handlers ----
  const openGradeModal = (item) => {
    setSelectedCourse(item);
    setGrade(item.grade || "");
    setGradeVisible(true);
  };

  const submitGrade = async () => {
    if (!selectedCourse) return;

    if (!grade.trim()) {
      Alert.alert("Error", "Please enter a grade");
      return;
    }

    try {
      setSavingGrade(true);
      const token = await getToken();

      const response = await apiFetch(`${BASE_URL}/Student/save-grade`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          courseId: selectedCourse.courseId,
          grade: grade.trim(),
        }),
      });

      const data = await response.json();

      if (response.ok) {
        Alert.alert("Success", "Grade saved successfully");
        setGradeVisible(false);
        loadTutors();
      } else {
        Alert.alert("Error", data.message || "Failed to save grade");
      }
    } catch (error) {
      console.log(error);
      Alert.alert("Error", "Network Error");
    } finally {
      setSavingGrade(false);
    }
  };

  const getInitials = (name) => {
    if (!name) return "T";
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  const renderTutor = ({ item }) => {
    return (
      <View style={styles.card}>
        {/* Tutor Header Info */}
        <View style={styles.cardHeader}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{getInitials(item.tutorName)}</Text>
          </View>
          <View style={styles.tutorDetails}>
            <Text style={styles.tutorName}>{item.tutorName}</Text>
            <View style={styles.courseRow}>
              <MaterialIcons name="book" size={14} color="#64748B" style={styles.courseIcon} />
              <Text style={styles.courseName}>{item.courseName}</Text>
            </View>
          </View>
          
          {item.grade ? (
            <View style={styles.gradeBadge}>
              <Text style={styles.gradeBadgeLabel}>GRADE</Text>
              <Text style={styles.gradeText}>{item.grade}</Text>
            </View>
          ) : null}
        </View>

        {/* Divider */}
        <View style={styles.cardDivider} />

        {/* Status Section */}
        <View style={styles.statusContainer}>
          {item.isCompleted ? (
            <View style={[styles.statusBadge, styles.completedBadge]}>
              <MaterialIcons name="check-circle" size={16} color="#059669" />
              <Text style={styles.completedText}>Course Completed</Text>
            </View>
          ) : (
            <View style={[styles.statusBadge, styles.waitingBadge]}>
              <MaterialIcons name="schedule" size={16} color="#D97706" />
              <Text style={styles.waitingText}>In Progress</Text>
            </View>
          )}
        </View>

        {/* Action Buttons Container */}
        <View style={styles.actionsRow}>
          {/* Grade Action */}
          <TouchableOpacity
            style={[styles.btn, styles.gradeBtn]}
            onPress={() => openGradeModal(item)}
            activeOpacity={0.8}
          >
            <MaterialIcons name="grade" size={18} color="#4F46E5" />
            <Text style={styles.gradeBtnText}>
              {item.grade ? "Update Grade" : "Add Grade"}
            </Text>
          </TouchableOpacity>

{item.isReplaced && (
            <View style={[styles.btn, styles.gradeBtn]}>
              <MaterialIcons name="swap-horiz" size={18} color="#4F46E5" />
              <Text style={styles.gradeBtnText}>Replaced</Text>
            </View>
          )}

{!item.isCompleted && !item.isReplaced && (
            <TouchableOpacity
              style={[styles.btn, styles.gradeBtn]}
              onPress={() =>
                navigation.navigate("RequestTutorReplacement", {
                  preselectedTutorId: item.tutorId,
                  preselectedCourseId: item.courseId,
                  preselectedTutorName: item.tutorName,
                  preselectedCourseName: item.courseName,
                })
              }
              activeOpacity={0.8}
            >
              <MaterialIcons name="swap-horiz" size={18} color="#4F46E5" />
              <Text style={styles.gradeBtnText}>Request Replacement</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={[styles.btn, styles.gradeBtn]}
            onPress={() => setRecommending(item)}
            activeOpacity={0.8}
          >
            <MaterialIcons name="thumb-up" size={18} color="#4F46E5" />
            <Text style={styles.gradeBtnText}>Recommend</Text>
          </TouchableOpacity>

          {/* Feedback Section */}
          {item.isCompleted && (
            <>
              {!item.feedbackGiven ? (
                <TouchableOpacity
                  style={[styles.btn, styles.feedbackBtn]}
                  onPress={() => openFeedbackModal(item)}
                  activeOpacity={0.8}
                >
                  <MaterialIcons name="rate-review" size={18} color="#FFFFFF" />
                  <Text style={styles.feedbackBtnText}>Give Feedback</Text>
                </TouchableOpacity>
              ) : (
                <View style={styles.feedbackDoneBadge}>
                  <MaterialIcons name="stars" size={16} color="#059669" />
                  <Text style={styles.feedbackDoneText}>Feedback Given</Text>
                </View>
              )}
            </>
          )}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor="#FFFFFF" barStyle="dark-content" />

      {/* Top Navigation Bar */}
      <View style={styles.header}>
        <TouchableOpacity 
          style={styles.backButton} 
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <MaterialIcons name="arrow-back-ios" size={20} color="#0F172A" />
        </TouchableOpacity>

        <Image
          source={require("../../../assets/images/logo.png")}
          style={styles.logo}
          resizeMode="contain"
        />

        <View style={{ width: 40 }} />
      </View>

      {/* Section Heading */}
      <View style={styles.titleContainer}>
        <Text style={styles.title}>My Tutors</Text>
        <Text style={styles.subtitle}>Track your coursework, grades, and tutor feedback</Text>
      </View>

      {/* Main Content Area */}
      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#4F46E5" />
          <Text style={styles.loadingText}>Fetching your tutors...</Text>
        </View>
      ) : (
        <FlatList
          data={tutors}
          keyExtractor={(item, index) => index.toString()}
          renderItem={renderTutor}
          ListHeaderComponent={<StudentRestrictionCards navigation={navigation} />}
          contentContainerStyle={styles.listContainer}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={() => (
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconCircle}>
                <MaterialIcons name="school" size={48} color="#94A3B8" />
              </View>
              <Text style={styles.emptyTitle}>No Tutors Found</Text>
              <Text style={styles.emptySubtitle}>
                You currently don't have any assigned tutors or active courses.
              </Text>
            </View>
          )}
        />
      )}

      <RecommendModal tutor={recommending} onClose={() => setRecommending(null)} />

      {/* Feedback Modal */}
      <Modal visible={feedbackVisible} transparent animationType="fade">
        <KeyboardAvoidingView 
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={styles.modalOverlay}
        >
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Tutor Feedback</Text>
                {selectedTutor && (
                  <Text style={styles.modalSubtitle}>{selectedTutor.tutorName}</Text>
                )}
              </View>
              <TouchableOpacity 
                onPress={() => setFeedbackVisible(false)}
                style={styles.closeModalBtn}
              >
                <MaterialIcons name="close" size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>Rating</Text>
              <View style={styles.ratingContainer}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <TouchableOpacity 
                    key={star} 
                    onPress={() => setRating(star)}
                    activeOpacity={0.7}
                    style={styles.starTouch}
                  >
                    <MaterialIcons
                      name={star <= rating ? "star" : "star-border"}
                      size={36}
                      color={star <= rating ? "#F59E0B" : "#CBD5E1"}
                    />
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={{ textAlign: "center", fontWeight: "700", color: "#64748B", marginBottom: 10 }}>
                {["Poor", "Fair", "Good", "Very Good", "Excellent"][rating - 1]} ({rating} / 5)
              </Text>

              <Text style={styles.inputLabel}>Your Feedback</Text>
              <TextInput
                style={styles.textArea}
                multiline
                numberOfLines={4}
                placeholder="How was your experience learning with this tutor?"
                placeholderTextColor="#94A3B8"
                maxLength={255}
                value={comment}
                onChangeText={setComment}
              />

              <View style={styles.modalFooter}>
                <TouchableOpacity
                  style={styles.cancelBtn}
                  onPress={() => setFeedbackVisible(false)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.cancelBtnText}>Cancel</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.submitBtn, submitting && styles.disabledBtn]}
                  onPress={submitFeedback}
                  disabled={submitting}
                  activeOpacity={0.8}
                >
                  {submitting ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Text style={styles.submitBtnText}>Submit Feedback</Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Grade Modal */}
      <Modal visible={gradeVisible} transparent animationType="fade">
        <KeyboardAvoidingView 
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={styles.modalOverlay}
        >
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Grade Record</Text>
                {selectedCourse && (
                  <Text style={styles.modalSubtitle}>{selectedCourse.courseName}</Text>
                )}
              </View>
              <TouchableOpacity 
                onPress={() => setGradeVisible(false)}
                style={styles.closeModalBtn}
              >
                <MaterialIcons name="close" size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>Enter Final or Current Grade</Text>
            <TextInput
              style={styles.gradeInput}
              placeholder="e.g. A, B+, 92%"
              placeholderTextColor="#94A3B8"
              value={grade}
              onChangeText={setGrade}
              autoCapitalize="characters"
              autoFocus
            />

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setGradeVisible(false)}
                activeOpacity={0.8}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.submitBtn, savingGrade && styles.disabledBtn]}
                onPress={submitGrade}
                disabled={savingGrade}
                activeOpacity={0.8}
              >
                {savingGrade ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.submitBtnText}>Save Grade</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
};

export default MyTutor;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },

  // Header Styles
  header: {
    height: 64,
    backgroundColor: "#FFFFFF",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },

  backButton: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: "#F1F5F9",
    justifyContent: "center",
    alignItems: "center",
  },

  logo: {
    width: 110,
    height: 36,
  },

  // Title Section
  titleContainer: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 10,
  },

  title: {
    fontSize: 26,
    fontWeight: "800",
    color: "#0F172A",
    letterSpacing: -0.5,
  },

  subtitle: {
    fontSize: 14,
    color: "#64748B",
    marginTop: 4,
  },

  // Loading & Empty States
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },

  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: "#64748B",
    fontWeight: "500",
  },

  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 60,
    paddingHorizontal: 30,
  },

  emptyIconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#E2E8F0",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
  },

  emptyTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1E293B",
  },

  emptySubtitle: {
    fontSize: 14,
    color: "#64748B",
    textAlign: "center",
    marginTop: 8,
    lineHeight: 20,
  },

  // List & Cards
  listContainer: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 40,
  },

  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    ...Platform.select({
      ios: {
        shadowColor: "#0F172A",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.05,
        shadowRadius: 12,
      },
      android: {
        elevation: 3,
      },
    }),
  },

  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
  },

  avatar: {
    width: 46,
    height: 46,
    borderRadius: 12,
    backgroundColor: "#EEF2FF",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E0E7FF",
  },

  avatarText: {
    color: "#4F46E5",
    fontSize: 16,
    fontWeight: "700",
  },

  tutorDetails: {
    flex: 1,
    marginLeft: 14,
  },

  tutorName: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0F172A",
  },

  courseRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 4,
  },

  courseIcon: {
    marginRight: 4,
  },

  courseName: {
    fontSize: 13,
    color: "#64748B",
    fontWeight: "500",
  },

  gradeBadge: {
    backgroundColor: "#F0FDFA",
    borderWidth: 1,
    borderColor: "#CCFBF1",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignItems: "center",
  },

  gradeBadgeLabel: {
    fontSize: 9,
    fontWeight: "800",
    color: "#0D9488",
    letterSpacing: 0.5,
  },

  gradeText: {
    fontSize: 15,
    fontWeight: "800",
    color: "#0F766E",
    marginTop: 1,
  },

  cardDivider: {
    height: 1,
    backgroundColor: "#F1F5F9",
    marginVertical: 14,
  },

  // Status Badges
  statusContainer: {
    flexDirection: "row",
    marginBottom: 14,
  },

  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },

  completedBadge: {
    backgroundColor: "#ECFDF5",
  },

  completedText: {
    color: "#047857",
    fontSize: 12,
    fontWeight: "600",
    marginLeft: 6,
  },

  waitingBadge: {
    backgroundColor: "#FFFBEB",
  },

  waitingText: {
    color: "#B45309",
    fontSize: 12,
    fontWeight: "600",
    marginLeft: 6,
  },

  // Action Buttons
  actionsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },

  btn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    height: 42,
    borderRadius: 10,
    paddingHorizontal: 14,
    flex: 1,
  },

  gradeBtn: {
    backgroundColor: "#EEF2FF",
    borderWidth: 1,
    borderColor: "#C7D2FE",
  },

  gradeBtnText: {
    color: "#4F46E5",
    fontWeight: "600",
    fontSize: 13,
    marginLeft: 6,
  },

  feedbackBtn: {
    backgroundColor: "#4F46E5",
  },

  feedbackBtnText: {
    color: "#FFFFFF",
    fontWeight: "600",
    fontSize: 13,
    marginLeft: 6,
  },

  feedbackDoneBadge: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    height: 42,
    backgroundColor: "#F0FDF4",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#DCFCE7",
  },

  feedbackDoneText: {
    color: "#166534",
    fontWeight: "600",
    fontSize: 13,
    marginLeft: 6,
  },

  // Modal Styling
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.5)",
    justifyContent: "center",
    padding: 20,
  },

  modalCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 22,
    maxHeight: "85%",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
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
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 20,
  },

  modalTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#0F172A",
  },

  modalSubtitle: {
    fontSize: 14,
    color: "#64748B",
    marginTop: 2,
  },

  closeModalBtn: {
    padding: 4,
    borderRadius: 8,
    backgroundColor: "#F1F5F9",
  },

  inputLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#334155",
    marginBottom: 8,
    marginTop: 10,
  },

  ratingContainer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    paddingVertical: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },

  starTouch: {
    paddingHorizontal: 6,
  },

  textArea: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    padding: 14,
    fontSize: 14,
    color: "#0F172A",
    height: 110,
    textAlignVertical: "top",
  },

  gradeInput: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    color: "#0F172A",
    fontWeight: "600",
  },

  modalFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 24,
    gap: 12,
  },

  cancelBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    backgroundColor: "#F1F5F9",
    justifyContent: "center",
    alignItems: "center",
  },

  cancelBtnText: {
    color: "#475569",
    fontWeight: "600",
    fontSize: 14,
  },

  submitBtn: {
    flex: 1.5,
    height: 46,
    borderRadius: 12,
    backgroundColor: "#4F46E5",
    justifyContent: "center",
    alignItems: "center",
  },

  submitBtnText: {
    color: "#FFFFFF",
    fontWeight: "600",
    fontSize: 14,
  },

  disabledBtn: {
    opacity: 0.7,
  },
});




























































// import React, { useEffect, useState } from "react";
// import {
//   View,
//   Text,
//   StyleSheet,
//   FlatList,
//   TouchableOpacity,
//   ActivityIndicator,
//   Alert,
//   Modal,
//   TextInput,
//   Image,
//   SafeAreaView,
//   StatusBar,
//   Platform,
//   KeyboardAvoidingView,
//   ScrollView,
// } from "react-native";
// import MaterialIcons from "react-native-vector-icons/MaterialIcons";
// import AsyncStorage from "@react-native-async-storage/async-storage";
// import { BASE_URL } from "../../config/api";

// const MyTutor = ({ navigation }) => {
//   const [tutors, setTutors] = useState([]);
//   const [loading, setLoading] = useState(true);

//   const [feedbackVisible, setFeedbackVisible] = useState(false);
//   const [selectedTutor, setSelectedTutor] = useState(null);

//   const [rating, setRating] = useState(5);
//   const [comment, setComment] = useState("");

//   const [submitting, setSubmitting] = useState(false);

//   // ---- Grade state ----
//   const [gradeVisible, setGradeVisible] = useState(false);
//   const [selectedCourse, setSelectedCourse] = useState(null);
//   const [grade, setGrade] = useState("");
//   const [savingGrade, setSavingGrade] = useState(false);

//   useEffect(() => {
//     loadTutors();
//   }, []);

//   const getToken = async () => {
//     return await AsyncStorage.getItem("token");
//   };

//   const loadTutors = async () => {
//     try {
//       setLoading(true);
//       const token = await getToken();

//       const response = await fetch(`${BASE_URL}/Student/my-tutors`, {
//         method: "GET",
//         headers: {
//           Authorization: `Bearer ${token}`,
//           "Content-Type": "application/json",
//         },
//       });

//       const data = await response.json();

//       if (response.ok) {
//         setTutors(data);
//       } else {
//         Alert.alert("Error", data.message || "Failed to load tutors");
//       }
//     } catch (error) {
//       console.log(error);
//       Alert.alert("Error", "Network Error");
//     } finally {
//       setLoading(false);
//     }
//   };

//   const openFeedbackModal = (item) => {
//     setSelectedTutor(item);
//     setRating(5);
//     setComment("");
//     setFeedbackVisible(true);
//   };

//   const submitFeedback = async () => {
//     if (!selectedTutor) return;

//     try {
//       setSubmitting(true);
//       const token = await getToken();

//       const response = await fetch(`${BASE_URL}/Student/give-feedback`, {
//         method: "POST",
//         headers: {
//           Authorization: `Bearer ${token}`,
//           "Content-Type": "application/json",
//         },
//         body: JSON.stringify({
//           tutorId: selectedTutor.tutorId,
//           courseId: selectedTutor.courseId,
//           rating: rating,
//           comment: comment,
//         }),
//       });

//       const data = await response.json();

//       if (response.ok) {
//         Alert.alert("Success", "Feedback submitted successfully");
//         setFeedbackVisible(false);
//         loadTutors();
//       } else {
//         Alert.alert("Error", data.message || "Failed");
//       }
//     } catch (error) {
//       console.log(error);
//       Alert.alert("Error", "Network Error");
//     } finally {
//       setSubmitting(false);
//     }
//   };

//   // ---- Grade handlers ----
//   const openGradeModal = (item) => {
//     setSelectedCourse(item);
//     setGrade(item.grade || "");
//     setGradeVisible(true);
//   };

//   const submitGrade = async () => {
//     if (!selectedCourse) return;

//     if (!grade.trim()) {
//       Alert.alert("Error", "Please enter a grade");
//       return;
//     }

//     try {
//       setSavingGrade(true);
//       const token = await getToken();

//       const response = await fetch(`${BASE_URL}/Student/save-grade`, {
//         method: "POST",
//         headers: {
//           Authorization: `Bearer ${token}`,
//           "Content-Type": "application/json",
//         },
//         body: JSON.stringify({
//           courseId: selectedCourse.courseId,
//           grade: grade.trim(),
//         }),
//       });

//       const data = await response.json();

//       if (response.ok) {
//         Alert.alert("Success", "Grade saved successfully");
//         setGradeVisible(false);
//         loadTutors();
//       } else {
//         Alert.alert("Error", data.message || "Failed to save grade");
//       }
//     } catch (error) {
//       console.log(error);
//       Alert.alert("Error", "Network Error");
//     } finally {
//       setSavingGrade(false);
//     }
//   };

//   const getInitials = (name) => {
//     if (!name) return "T";
//     return name
//       .split(" ")
//       .map((n) => n[0])
//       .join("")
//       .toUpperCase()
//       .slice(0, 2);
//   };

//   const renderTutor = ({ item }) => {
//     return (
//       <View style={styles.card}>
//         {/* Tutor Header Info */}
//         <View style={styles.cardHeader}>
//           <View style={styles.avatar}>
//             <Text style={styles.avatarText}>{getInitials(item.tutorName)}</Text>
//           </View>
//           <View style={styles.tutorDetails}>
//             <Text style={styles.tutorName}>{item.tutorName}</Text>
//             <View style={styles.courseRow}>
//               <MaterialIcons name="book" size={14} color="#64748B" style={styles.courseIcon} />
//               <Text style={styles.courseName}>{item.courseName}</Text>
//             </View>
//           </View>
          
//           {item.grade ? (
//             <View style={styles.gradeBadge}>
//               <Text style={styles.gradeBadgeLabel}>GRADE</Text>
//               <Text style={styles.gradeText}>{item.grade}</Text>
//             </View>
//           ) : null}
//         </View>

//         {/* Divider */}
//         <View style={styles.cardDivider} />

//         {/* Status Section */}
//         <View style={styles.statusContainer}>
//           {item.isCompleted ? (
//             <View style={[styles.statusBadge, styles.completedBadge]}>
//               <MaterialIcons name="check-circle" size={16} color="#059669" />
//               <Text style={styles.completedText}>Course Completed</Text>
//             </View>
//           ) : (
//             <View style={[styles.statusBadge, styles.waitingBadge]}>
//               <MaterialIcons name="schedule" size={16} color="#D97706" />
//               <Text style={styles.waitingText}>In Progress</Text>
//             </View>
//           )}
//         </View>

//         {/* Action Buttons Container */}
//         <View style={styles.actionsRow}>
//           {/* Grade Action */}
//           <TouchableOpacity
//             style={[styles.btn, styles.gradeBtn]}
//             onPress={() => openGradeModal(item)}
//             activeOpacity={0.8}
//           >
//             <MaterialIcons name="grade" size={18} color="#4F46E5" />
//             <Text style={styles.gradeBtnText}>
//               {item.grade ? "Update Grade" : "Add Grade"}
//             </Text>
//           </TouchableOpacity>

//           {/* Feedback Section */}
//           {item.isCompleted && (
//             <>
//               {!item.feedbackGiven ? (
//                 <TouchableOpacity
//                   style={[styles.btn, styles.feedbackBtn]}
//                   onPress={() => openFeedbackModal(item)}
//                   activeOpacity={0.8}
//                 >
//                   <MaterialIcons name="rate-review" size={18} color="#FFFFFF" />
//                   <Text style={styles.feedbackBtnText}>Give Feedback</Text>
//                 </TouchableOpacity>
//               ) : (
//                 <View style={styles.feedbackDoneBadge}>
//                   <MaterialIcons name="stars" size={16} color="#059669" />
//                   <Text style={styles.feedbackDoneText}>Feedback Given</Text>
//                 </View>
//               )}
//             </>
//           )}
//         </View>
//       </View>
//     );
//   };

//   return (
//     <SafeAreaView style={styles.container}>
//       <StatusBar backgroundColor="#FFFFFF" barStyle="dark-content" />

//       {/* Top Navigation Bar */}
//       <View style={styles.header}>
//         <TouchableOpacity 
//           style={styles.backButton} 
//           onPress={() => navigation.goBack()}
//           hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
//         >
//           <MaterialIcons name="arrow-back-ios" size={20} color="#0F172A" />
//         </TouchableOpacity>

//         <Image
//           source={require("../../../assets/images/logo.png")}
//           style={styles.logo}
//           resizeMode="contain"
//         />

//         <View style={{ width: 40 }} />
//       </View>

//       {/* Section Heading */}
//       <View style={styles.titleContainer}>
//         <Text style={styles.title}>My Tutors</Text>
//         <Text style={styles.subtitle}>Track your coursework, grades, and tutor feedback</Text>
//       </View>

//       {/* Main Content Area */}
//       {loading ? (
//         <View style={styles.loadingContainer}>
//           <ActivityIndicator size="large" color="#4F46E5" />
//           <Text style={styles.loadingText}>Fetching your tutors...</Text>
//         </View>
//       ) : (
//         <FlatList
//           data={tutors}
//           keyExtractor={(item, index) => index.toString()}
//           renderItem={renderTutor}
//           contentContainerStyle={styles.listContainer}
//           showsVerticalScrollIndicator={false}
//           ListEmptyComponent={() => (
//             <View style={styles.emptyContainer}>
//               <View style={styles.emptyIconCircle}>
//                 <MaterialIcons name="school" size={48} color="#94A3B8" />
//               </View>
//               <Text style={styles.emptyTitle}>No Tutors Found</Text>
//               <Text style={styles.emptySubtitle}>
//                 You currently don't have any assigned tutors or active courses.
//               </Text>
//             </View>
//           )}
//         />
//       )}

//       {/* Feedback Modal */}
//       <Modal visible={feedbackVisible} transparent animationType="fade">
//         <KeyboardAvoidingView 
//           behavior={Platform.OS === "ios" ? "padding" : "height"}
//           style={styles.modalOverlay}
//         >
//           <View style={styles.modalCard}>
//             <View style={styles.modalHeader}>
//               <View>
//                 <Text style={styles.modalTitle}>Tutor Feedback</Text>
//                 {selectedTutor && (
//                   <Text style={styles.modalSubtitle}>{selectedTutor.tutorName}</Text>
//                 )}
//               </View>
//               <TouchableOpacity 
//                 onPress={() => setFeedbackVisible(false)}
//                 style={styles.closeModalBtn}
//               >
//                 <MaterialIcons name="close" size={20} color="#64748B" />
//               </TouchableOpacity>
//             </View>

//             <ScrollView showsVerticalScrollIndicator={false}>
//               <Text style={styles.inputLabel}>Rating</Text>
//               <View style={styles.ratingContainer}>
//                 {[1, 2, 3, 4, 5].map((star) => (
//                   <TouchableOpacity 
//                     key={star} 
//                     onPress={() => setRating(star)}
//                     activeOpacity={0.7}
//                     style={styles.starTouch}
//                   >
//                     <MaterialIcons
//                       name={star <= rating ? "star" : "star-border"}
//                       size={36}
//                       color={star <= rating ? "#F59E0B" : "#CBD5E1"}
//                     />
//                   </TouchableOpacity>
//                 ))}
//               </View>

//               <Text style={styles.inputLabel}>Your Feedback</Text>
//               <TextInput
//                 style={styles.textArea}
//                 multiline
//                 numberOfLines={4}
//                 placeholder="How was your experience learning with this tutor?"
//                 placeholderTextColor="#94A3B8"
//                 value={comment}
//                 onChangeText={setComment}
//               />

//               <View style={styles.modalFooter}>
//                 <TouchableOpacity
//                   style={styles.cancelBtn}
//                   onPress={() => setFeedbackVisible(false)}
//                   activeOpacity={0.8}
//                 >
//                   <Text style={styles.cancelBtnText}>Cancel</Text>
//                 </TouchableOpacity>

//                 <TouchableOpacity
//                   style={[styles.submitBtn, submitting && styles.disabledBtn]}
//                   onPress={submitFeedback}
//                   disabled={submitting}
//                   activeOpacity={0.8}
//                 >
//                   {submitting ? (
//                     <ActivityIndicator color="#FFFFFF" size="small" />
//                   ) : (
//                     <Text style={styles.submitBtnText}>Submit Feedback</Text>
//                   )}
//                 </TouchableOpacity>
//               </View>
//             </ScrollView>
//           </View>
//         </KeyboardAvoidingView>
//       </Modal>

//       {/* Grade Modal */}
//       <Modal visible={gradeVisible} transparent animationType="fade">
//         <KeyboardAvoidingView 
//           behavior={Platform.OS === "ios" ? "padding" : "height"}
//           style={styles.modalOverlay}
//         >
//           <View style={styles.modalCard}>
//             <View style={styles.modalHeader}>
//               <View>
//                 <Text style={styles.modalTitle}>Grade Record</Text>
//                 {selectedCourse && (
//                   <Text style={styles.modalSubtitle}>{selectedCourse.courseName}</Text>
//                 )}
//               </View>
//               <TouchableOpacity 
//                 onPress={() => setGradeVisible(false)}
//                 style={styles.closeModalBtn}
//               >
//                 <MaterialIcons name="close" size={20} color="#64748B" />
//               </TouchableOpacity>
//             </View>

//             <Text style={styles.inputLabel}>Enter Final or Current Grade</Text>
//             <TextInput
//               style={styles.gradeInput}
//               placeholder="e.g. A, B+, 92%"
//               placeholderTextColor="#94A3B8"
//               value={grade}
//               onChangeText={setGrade}
//               autoCapitalize="characters"
//               autoFocus
//             />

//             <View style={styles.modalFooter}>
//               <TouchableOpacity
//                 style={styles.cancelBtn}
//                 onPress={() => setGradeVisible(false)}
//                 activeOpacity={0.8}
//               >
//                 <Text style={styles.cancelBtnText}>Cancel</Text>
//               </TouchableOpacity>

//               <TouchableOpacity
//                 style={[styles.submitBtn, savingGrade && styles.disabledBtn]}
//                 onPress={submitGrade}
//                 disabled={savingGrade}
//                 activeOpacity={0.8}
//               >
//                 {savingGrade ? (
//                   <ActivityIndicator color="#FFFFFF" size="small" />
//                 ) : (
//                   <Text style={styles.submitBtnText}>Save Grade</Text>
//                 )}
//               </TouchableOpacity>
//             </View>
//           </View>
//         </KeyboardAvoidingView>
//       </Modal>
//     </SafeAreaView>
//   );
// };

// export default MyTutor;

// const styles = StyleSheet.create({
//   container: {
//     flex: 1,
//     backgroundColor: "#F8FAFC",
//   },

//   // Header Styles
//   header: {
//     height: 64,
//     backgroundColor: "#FFFFFF",
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//     paddingHorizontal: 20,
//     borderBottomWidth: 1,
//     borderBottomColor: "#F1F5F9",
//   },

//   backButton: {
//     width: 40,
//     height: 40,
//     borderRadius: 10,
//     backgroundColor: "#F1F5F9",
//     justifyContent: "center",
//     alignItems: "center",
//   },

//   logo: {
//     width: 110,
//     height: 36,
//   },

//   // Title Section
//   titleContainer: {
//     paddingHorizontal: 20,
//     paddingTop: 20,
//     paddingBottom: 10,
//   },

//   title: {
//     fontSize: 26,
//     fontWeight: "800",
//     color: "#0F172A",
//     letterSpacing: -0.5,
//   },

//   subtitle: {
//     fontSize: 14,
//     color: "#64748B",
//     marginTop: 4,
//   },

//   // Loading & Empty States
//   loadingContainer: {
//     flex: 1,
//     justifyContent: "center",
//     alignItems: "center",
//   },

//   loadingText: {
//     marginTop: 12,
//     fontSize: 14,
//     color: "#64748B",
//     fontWeight: "500",
//   },

//   emptyContainer: {
//     alignItems: "center",
//     justifyContent: "center",
//     paddingTop: 60,
//     paddingHorizontal: 30,
//   },

//   emptyIconCircle: {
//     width: 80,
//     height: 80,
//     borderRadius: 40,
//     backgroundColor: "#E2E8F0",
//     justifyContent: "center",
//     alignItems: "center",
//     marginBottom: 16,
//   },

//   emptyTitle: {
//     fontSize: 18,
//     fontWeight: "700",
//     color: "#1E293B",
//   },

//   emptySubtitle: {
//     fontSize: 14,
//     color: "#64748B",
//     textAlign: "center",
//     marginTop: 8,
//     lineHeight: 20,
//   },

//   // List & Cards
//   listContainer: {
//     paddingHorizontal: 20,
//     paddingTop: 10,
//     paddingBottom: 40,
//   },

//   card: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 16,
//     padding: 16,
//     marginBottom: 16,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     ...Platform.select({
//       ios: {
//         shadowColor: "#0F172A",
//         shadowOffset: { width: 0, height: 4 },
//         shadowOpacity: 0.05,
//         shadowRadius: 12,
//       },
//       android: {
//         elevation: 3,
//       },
//     }),
//   },

//   cardHeader: {
//     flexDirection: "row",
//     alignItems: "center",
//   },

//   avatar: {
//     width: 46,
//     height: 46,
//     borderRadius: 12,
//     backgroundColor: "#EEF2FF",
//     justifyContent: "center",
//     alignItems: "center",
//     borderWidth: 1,
//     borderColor: "#E0E7FF",
//   },

//   avatarText: {
//     color: "#4F46E5",
//     fontSize: 16,
//     fontWeight: "700",
//   },

//   tutorDetails: {
//     flex: 1,
//     marginLeft: 14,
//   },

//   tutorName: {
//     fontSize: 16,
//     fontWeight: "700",
//     color: "#0F172A",
//   },

//   courseRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     marginTop: 4,
//   },

//   courseIcon: {
//     marginRight: 4,
//   },

//   courseName: {
//     fontSize: 13,
//     color: "#64748B",
//     fontWeight: "500",
//   },

//   gradeBadge: {
//     backgroundColor: "#F0FDFA",
//     borderWidth: 1,
//     borderColor: "#CCFBF1",
//     borderRadius: 10,
//     paddingHorizontal: 10,
//     paddingVertical: 6,
//     alignItems: "center",
//   },

//   gradeBadgeLabel: {
//     fontSize: 9,
//     fontWeight: "800",
//     color: "#0D9488",
//     letterSpacing: 0.5,
//   },

//   gradeText: {
//     fontSize: 15,
//     fontWeight: "800",
//     color: "#0F766E",
//     marginTop: 1,
//   },

//   cardDivider: {
//     height: 1,
//     backgroundColor: "#F1F5F9",
//     marginVertical: 14,
//   },

//   // Status Badges
//   statusContainer: {
//     flexDirection: "row",
//     marginBottom: 14,
//   },

//   statusBadge: {
//     flexDirection: "row",
//     alignItems: "center",
//     paddingHorizontal: 10,
//     paddingVertical: 5,
//     borderRadius: 20,
//   },

//   completedBadge: {
//     backgroundColor: "#ECFDF5",
//   },

//   completedText: {
//     color: "#047857",
//     fontSize: 12,
//     fontWeight: "600",
//     marginLeft: 6,
//   },

//   waitingBadge: {
//     backgroundColor: "#FFFBEB",
//   },

//   waitingText: {
//     color: "#B45309",
//     fontSize: 12,
//     fontWeight: "600",
//     marginLeft: 6,
//   },

//   // Action Buttons
//   actionsRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//     gap: 10,
//   },

//   btn: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//     height: 42,
//     borderRadius: 10,
//     paddingHorizontal: 14,
//     flex: 1,
//   },

//   gradeBtn: {
//     backgroundColor: "#EEF2FF",
//     borderWidth: 1,
//     borderColor: "#C7D2FE",
//   },

//   gradeBtnText: {
//     color: "#4F46E5",
//     fontWeight: "600",
//     fontSize: 13,
//     marginLeft: 6,
//   },

//   feedbackBtn: {
//     backgroundColor: "#4F46E5",
//   },

//   feedbackBtnText: {
//     color: "#FFFFFF",
//     fontWeight: "600",
//     fontSize: 13,
//     marginLeft: 6,
//   },

//   feedbackDoneBadge: {
//     flex: 1,
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//     height: 42,
//     backgroundColor: "#F0FDF4",
//     borderRadius: 10,
//     borderWidth: 1,
//     borderColor: "#DCFCE7",
//   },

//   feedbackDoneText: {
//     color: "#166534",
//     fontWeight: "600",
//     fontSize: 13,
//     marginLeft: 6,
//   },

//   // Modal Styling
//   modalOverlay: {
//     flex: 1,
//     backgroundColor: "rgba(15, 23, 42, 0.5)",
//     justifyContent: "center",
//     padding: 20,
//   },

//   modalCard: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 20,
//     padding: 22,
//     maxHeight: "85%",
//     ...Platform.select({
//       ios: {
//         shadowColor: "#000",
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
//     flexDirection: "row",
//     justifyContent: "space-between",
//     alignItems: "flex-start",
//     marginBottom: 20,
//   },

//   modalTitle: {
//     fontSize: 20,
//     fontWeight: "700",
//     color: "#0F172A",
//   },

//   modalSubtitle: {
//     fontSize: 14,
//     color: "#64748B",
//     marginTop: 2,
//   },

//   closeModalBtn: {
//     padding: 4,
//     borderRadius: 8,
//     backgroundColor: "#F1F5F9",
//   },

//   inputLabel: {
//     fontSize: 13,
//     fontWeight: "600",
//     color: "#334155",
//     marginBottom: 8,
//     marginTop: 10,
//   },

//   ratingContainer: {
//     flexDirection: "row",
//     justifyContent: "center",
//     alignItems: "center",
//     backgroundColor: "#F8FAFC",
//     borderRadius: 12,
//     paddingVertical: 12,
//     marginBottom: 12,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//   },

//   starTouch: {
//     paddingHorizontal: 6,
//   },

//   textArea: {
//     backgroundColor: "#F8FAFC",
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     borderRadius: 12,
//     padding: 14,
//     fontSize: 14,
//     color: "#0F172A",
//     height: 110,
//     textAlignVertical: "top",
//   },

//   gradeInput: {
//     backgroundColor: "#F8FAFC",
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     borderRadius: 12,
//     padding: 14,
//     fontSize: 16,
//     color: "#0F172A",
//     fontWeight: "600",
//   },

//   modalFooter: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//     marginTop: 24,
//     gap: 12,
//   },

//   cancelBtn: {
//     flex: 1,
//     height: 46,
//     borderRadius: 12,
//     backgroundColor: "#F1F5F9",
//     justifyContent: "center",
//     alignItems: "center",
//   },

//   cancelBtnText: {
//     color: "#475569",
//     fontWeight: "600",
//     fontSize: 14,
//   },

//   submitBtn: {
//     flex: 1.5,
//     height: 46,
//     borderRadius: 12,
//     backgroundColor: "#4F46E5",
//     justifyContent: "center",
//     alignItems: "center",
//   },

//   submitBtnText: {
//     color: "#FFFFFF",
//     fontWeight: "600",
//     fontSize: 14,
//   },

//   disabledBtn: {
//     opacity: 0.7,
//   },
// });

