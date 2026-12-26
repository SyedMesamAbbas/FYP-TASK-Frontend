import React, { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Picker } from "@react-native-picker/picker";
import Icon from "react-native-vector-icons/MaterialIcons";
import { useFocusEffect } from "@react-navigation/native";
import { complaintsApi } from "../../services/complaintsApi";
import colors from "./colors";

const REASONS = [
  "Misbehavior / Misconduct",
  "Unprofessional Behavior",
  "Payment Issues",
  "Attendance Issues",
  "Harassment / Inappropriate Behavior",
  "Violation of Terms and Conditions",
  "Communication Issues",
  "Other",
];

const STATUS_COLORS = {
  Pending: { bg: "#FEF3C7", text: "#92400E" },
  UnderReview: { bg: "#DBEAFE", text: "#1D4ED8" },
  Resolved: { bg: "#DCFCE7", text: "#166534" },
  Rejected: { bg: "#FEE2E2", text: "#B91C1C" },
};

const formatStatus = value =>
  value === "UnderReview" ? "Under Review" : value || "Pending";

const formatDate = value => {
  if (!value) return "—";
  const date = String(value).replace("T", " ");
  return date.length > 16 ? date.slice(0, 16) : date;
};

const ComplaintUserScreen = ({ navigation, role }) => {
  const [complaints, setComplaints] = useState([]);
  const [people, setPeople] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formVisible, setFormVisible] = useState(false);
  const [detailVisible, setDetailVisible] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedComplaint, setSelectedComplaint] = useState(null);
  const [history, setHistory] = useState([]);
  const [selectedPersonId, setSelectedPersonId] = useState("");
  const [selectedRequestId, setSelectedRequestId] = useState("");
  const [reason, setReason] = useState("");
  const [otherReason, setOtherReason] = useState("");
  const [description, setDescription] = useState("");

  const otherRole = role === "Tutor" ? "Student" : "Tutor";
  const accent = colors?.primary || "#4F46E5";
  const selectedPerson = useMemo(
    () => people.find(person => String(person.user_id) === selectedPersonId),
    [people, selectedPersonId],
  );

  const loadScreen = useCallback(async (showSpinner = true) => {
    try {
      if (showSpinner) setLoading(true);
      const [peopleResponse, complaintResponse] = await Promise.all([
        complaintsApi.eligiblePeople(),
        complaintsApi.myComplaints(),
      ]);
      setPeople(Array.isArray(peopleResponse.data) ? peopleResponse.data : []);
      setComplaints(Array.isArray(complaintResponse.data) ? complaintResponse.data : []);
    } catch (error) {
      Alert.alert("Unable to load complaints", error?.message || "Please try again.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadScreen();
    }, [loadScreen]),
  );

  const resetForm = () => {
    setSelectedPersonId("");
    setSelectedRequestId("");
    setReason("");
    setOtherReason("");
    setDescription("");
  };

  const openForm = () => {
    resetForm();
    setFormVisible(true);
  };

  const submitComplaint = async () => {
    if (!selectedPersonId) {
      Alert.alert("Select a user", `Choose the ${otherRole.toLowerCase()} you are complaining about.`);
      return;
    }
    if (!reason) {
      Alert.alert("Select a reason", "Choose a complaint reason to continue.");
      return;
    }
    if (reason === "Other" && !otherReason.trim()) {
      Alert.alert("Specify the reason", "Enter a short reason when you select Other.");
      return;
    }
    if (description.trim().length < 10) {
      Alert.alert("Add more detail", "Description must be at least 10 characters.");
      return;
    }

    Alert.alert(
      "Submit complaint?",
      "Your complaint will be sent to an Admin for review. Submitting a complaint does not automatically penalize the other user.",
      [
        { text: "Review", style: "cancel" },
        {
          text: "Submit",
          onPress: async () => {
            if (submitting) return;
            setSubmitting(true);
            try {
              await complaintsApi.submit({
                accused_user_id: Number(selectedPersonId),
                related_request_id: selectedRequestId ? Number(selectedRequestId) : null,
                complaint_reason: reason,
                other_reason: reason === "Other" ? otherReason.trim() : null,
                complaint_description: description.trim(),
              });
              setFormVisible(false);
              resetForm();
              await loadScreen(false);
              Alert.alert("Complaint submitted", "Your complaint is now Pending and available to the Admin team.");
            } catch (error) {
              Alert.alert("Could not submit complaint", error?.message || "Please try again.");
            } finally {
              setSubmitting(false);
            }
          },
        },
      ],
    );
  };

  const openDetails = async item => {
    setDetailVisible(true);
    setDetailLoading(true);
    setSelectedComplaint(null);
    setHistory([]);
    try {
      const response = await complaintsApi.myComplaint(item.complaint_id);
      setSelectedComplaint(response.complaint);
      setHistory(Array.isArray(response.history) ? response.history : []);
    } catch (error) {
      setDetailVisible(false);
      Alert.alert("Unable to load complaint", error?.message || "Please try again.");
    } finally {
      setDetailLoading(false);
    }
  };

  const renderStatus = status => {
    const palette = STATUS_COLORS[status] || STATUS_COLORS.Pending;
    return (
      <View style={[styles.statusPill, { backgroundColor: palette.bg }]}>
        <Text style={[styles.statusText, { color: palette.text }]}>{formatStatus(status)}</Text>
      </View>
    );
  };

  const renderComplaint = item => (
    <TouchableOpacity
      key={item.complaint_id}
      style={styles.complaintCard}
      onPress={() => openDetails(item)}
      activeOpacity={0.82}
    >
      <View style={styles.cardTop}>
        <View style={styles.cardIcon}>
          <Icon name="report-problem" size={20} color={accent} />
        </View>
        {renderStatus(item.status)}
      </View>
      <Text style={styles.cardTitle}>{item.accused_name || otherRole}</Text>
      <Text style={styles.cardReason} numberOfLines={2}>
        {item.complaint_reason === "Other" ? item.other_reason : item.complaint_reason}
      </Text>
      <Text style={styles.cardMeta}>
        {item.course_name ? `${item.course_name} · ` : ""}{formatDate(item.created_at)}
      </Text>
      <Text style={styles.detailsLink}>View details and Admin response  ›</Text>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerIcon} onPress={() => navigation.goBack()} accessibilityLabel="Go back">
          <Icon name="arrow-back" size={23} color="#0F172A" />
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>Complaints</Text>
          <Text style={styles.headerSubtitle}>{role} support and case history</Text>
        </View>
        <TouchableOpacity
          style={styles.headerIcon}
          onPress={async () => { setRefreshing(true); await loadScreen(false); }}
          accessibilityLabel="Refresh complaints"
        >
          <Icon name="refresh" size={23} color="#0F172A" />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadScreen(false); }} tintColor={accent} />}
      >
        <View style={styles.introCard}>
          <View style={styles.introIcon}><Icon name="support-agent" size={28} color={accent} /></View>
          <View style={styles.introCopy}>
            <Text style={styles.introTitle}>Need Admin support?</Text>
            <Text style={styles.introText}>Submit a complaint about a {otherRole.toLowerCase()} {role === "Parent" ? "who has taught your child" : "you have studied or worked with"}. Admin will review it; submitting does not automatically penalize anyone.</Text>
          </View>
        </View>

        <TouchableOpacity style={styles.launchButton} onPress={openForm} activeOpacity={0.84}>
          <Icon name="add-circle-outline" size={21} color="#FFFFFF" />
          <Text style={styles.launchButtonText}>Launch Complaint</Text>
        </TouchableOpacity>

        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>My complaints</Text>
            <Text style={styles.sectionSubtitle}>{complaints.length} submitted</Text>
          </View>
          <TouchableOpacity onPress={() => { setRefreshing(true); loadScreen(false); }} style={styles.smallRefresh}>
            <Icon name="sync" size={18} color={accent} />
            <Text style={[styles.smallRefreshText, { color: accent }]}>Refresh</Text>
          </TouchableOpacity>
        </View>

        {loading ? (
          <View style={styles.centerState}><ActivityIndicator size="large" color={accent} /><Text style={styles.stateText}>Loading complaints…</Text></View>
        ) : complaints.length ? (
          complaints.map(renderComplaint)
        ) : (
          <View style={styles.emptyCard}>
            <Icon name="task-alt" size={36} color="#94A3B8" />
            <Text style={styles.emptyTitle}>No complaints yet</Text>
            <Text style={styles.emptyText}>Any complaint you submit will appear here with its current status and Admin response.</Text>
          </View>
        )}
      </ScrollView>

      <Modal visible={formVisible} animationType="slide" onRequestClose={() => !submitting && setFormVisible(false)}>
        <SafeAreaView style={styles.modalSafe}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setFormVisible(false)} disabled={submitting} style={styles.headerIcon}>
              <Icon name="close" size={23} color="#0F172A" />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Launch Complaint</Text>
            <View style={styles.headerIcon} />
          </View>
          <ScrollView contentContainerStyle={styles.formContent} keyboardShouldPersistTaps="handled">
            <Text style={styles.formIntro}>Choose a person connected to an existing or previous class. A related class is optional.</Text>

            <Text style={styles.label}>Select {otherRole} *</Text>
            <View style={styles.pickerBox}>
              <Picker
                selectedValue={selectedPersonId}
                onValueChange={value => { setSelectedPersonId(String(value || "")); setSelectedRequestId(""); }}
              >
                <Picker.Item label={`Choose a ${otherRole.toLowerCase()}…`} value="" />
                {people.map(person => (
                  <Picker.Item key={person.user_id} label={person.full_name || `${otherRole} #${person.user_id}`} value={String(person.user_id)} />
                ))}
              </Picker>
            </View>
            {!people.length && !loading && <Text style={styles.helperText}>No eligible {otherRole.toLowerCase()} was found from your existing or previous classes.</Text>}

            <Text style={styles.label}>Related course/class (optional)</Text>
            <View style={styles.pickerBox}>
              <Picker selectedValue={selectedRequestId} onValueChange={value => setSelectedRequestId(String(value || ""))} enabled={!!selectedPerson}>
                <Picker.Item label="Not related to a specific class" value="" />
                {(selectedPerson?.requests || []).map(item => (
                  <Picker.Item
                    key={item.request_id}
                    value={String(item.request_id)}
                    label={`${item.course_name || "Course"} · ${item.class_date || "date n/a"} · ${item.request_status || "Class"}`}
                  />
                ))}
              </Picker>
            </View>

            <Text style={styles.label}>Complaint reason *</Text>
            <View style={styles.pickerBox}>
              <Picker selectedValue={reason} onValueChange={setReason}>
                <Picker.Item label="Choose a reason…" value="" />
                {REASONS.map(value => <Picker.Item key={value} label={value} value={value} />)}
              </Picker>
            </View>

            {reason === "Other" && (
              <>
                <Text style={styles.label}>Specify reason *</Text>
                <TextInput
                  value={otherReason}
                  onChangeText={setOtherReason}
                  style={styles.input}
                  placeholder="Briefly specify the complaint reason"
                  maxLength={200}
                />
                <Text style={styles.helperText}>{otherReason.length}/200</Text>
              </>
            )}

            <Text style={styles.label}>Complaint description *</Text>
            <TextInput
              value={description}
              onChangeText={setDescription}
              style={[styles.input, styles.multilineInput]}
              placeholder="Describe what happened, including relevant dates or context. Avoid sharing unnecessary sensitive information."
              multiline
              textAlignVertical="top"
              maxLength={4000}
            />
            <Text style={styles.helperText}>{description.length}/4000 · At least 10 characters</Text>

            <TouchableOpacity style={[styles.submitButton, (submitting || !people.length) && styles.disabledButton]} onPress={submitComplaint} disabled={submitting || !people.length} activeOpacity={0.84}>
              {submitting ? <ActivityIndicator color="#FFFFFF" /> : <Icon name="send" size={19} color="#FFFFFF" />}
              <Text style={styles.submitButtonText}>{submitting ? "Submitting…" : "Submit for Admin review"}</Text>
            </TouchableOpacity>
          </ScrollView>
        </SafeAreaView>
      </Modal>

      <Modal visible={detailVisible} animationType="slide" onRequestClose={() => setDetailVisible(false)}>
        <SafeAreaView style={styles.modalSafe}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setDetailVisible(false)} style={styles.headerIcon}>
              <Icon name="arrow-back" size={23} color="#0F172A" />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Complaint details</Text>
            <View style={styles.headerIcon} />
          </View>
          {detailLoading ? (
            <View style={styles.centerState}><ActivityIndicator size="large" color={accent} /><Text style={styles.stateText}>Loading details…</Text></View>
          ) : selectedComplaint ? (
            <ScrollView contentContainerStyle={styles.detailContent}>
              <View style={styles.detailStatusRow}>
                <Text style={styles.detailHeading}>Case #{selectedComplaint.complaint_id}</Text>
                {renderStatus(selectedComplaint.status)}
              </View>
              <Detail label="Submitted about" value={`${selectedComplaint.accused_name || otherRole} (${selectedComplaint.accused_role || otherRole})`} />
              <Detail label="Reason" value={selectedComplaint.complaint_reason === "Other" ? selectedComplaint.other_reason : selectedComplaint.complaint_reason} />
              <Detail label="Description" value={selectedComplaint.complaint_description} />
              <Detail label="Related course" value={selectedComplaint.course_name || "Not specified"} />
              <Detail label="Related class" value={selectedComplaint.class_date ? `${selectedComplaint.class_date} · ${selectedComplaint.class_day || ""} ${selectedComplaint.class_time || ""}` : "Not specified"} />
              <Detail label="Submitted" value={formatDate(selectedComplaint.created_at)} />
              <Detail label="Last updated" value={formatDate(selectedComplaint.updated_at)} />
              {selectedComplaint.resolved_at ? <Detail label="Resolved" value={formatDate(selectedComplaint.resolved_at)} /> : null}

              <View style={styles.responseCard}>
                <Text style={styles.responseTitle}><Icon name="admin-panel-settings" size={18} color="#4F46E5" />  Admin response</Text>
                <Text style={styles.responseText}>{selectedComplaint.admin_response || "No Admin response yet. Your complaint is in the review queue."}</Text>
                {selectedComplaint.reviewed_by_name ? <Text style={styles.responseMeta}>Reviewed by {selectedComplaint.reviewed_by_name}</Text> : null}
              </View>

              <Text style={styles.historyTitle}>Complaint history</Text>
              {history.length ? history.map(item => (
                <View style={styles.historyRow} key={item.history_id}>
                  <View style={styles.timelineDot} />
                  <View style={styles.historyContent}>
                    <Text style={styles.historyStatus}>{formatStatus(item.new_status)}</Text>
                    <Text style={styles.historyMeta}>{item.changed_by_role} · {item.changed_by_name || "Account"} · {formatDate(item.created_at)}</Text>
                    {item.admin_response ? <Text style={styles.historyResponse}>{item.admin_response}</Text> : null}
                  </View>
                </View>
              )) : <Text style={styles.helperText}>No status history yet.</Text>}
            </ScrollView>
          ) : null}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
};

const Detail = ({ label, value }) => (
  <View style={styles.detailRow}>
    <Text style={styles.detailLabel}>{label}</Text>
    <Text style={styles.detailValue}>{value || "—"}</Text>
  </View>
);

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#F8FAFC" },
  modalSafe: { flex: 1, backgroundColor: "#F8FAFC" },
  header: { minHeight: 68, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", backgroundColor: "#FFFFFF", borderBottomWidth: 1, borderBottomColor: "#E2E8F0" },
  headerIcon: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  headerTitleWrap: { flex: 1, paddingHorizontal: 6 },
  headerTitle: { fontSize: 19, fontWeight: "800", color: "#0F172A" },
  headerSubtitle: { fontSize: 12, color: "#64748B", marginTop: 2 },
  content: { padding: 18, paddingBottom: 36 },
  introCard: { borderRadius: 16, padding: 16, backgroundColor: "#EEF2FF", flexDirection: "row", alignItems: "flex-start", marginBottom: 14 },
  introIcon: { width: 42, height: 42, borderRadius: 13, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", marginRight: 12 },
  introCopy: { flex: 1 },
  introTitle: { color: "#1E1B4B", fontSize: 15, fontWeight: "800", marginBottom: 5 },
  introText: { color: "#4338CA", fontSize: 12, lineHeight: 18 },
  launchButton: { backgroundColor: "#4F46E5", borderRadius: 13, minHeight: 50, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9, marginBottom: 22 },
  launchButtonText: { color: "#FFFFFF", fontWeight: "800", fontSize: 15 },
  sectionHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  sectionTitle: { color: "#0F172A", fontSize: 19, fontWeight: "800" },
  sectionSubtitle: { color: "#64748B", fontSize: 12, marginTop: 3 },
  smallRefresh: { flexDirection: "row", alignItems: "center", gap: 4, padding: 6 },
  smallRefreshText: { fontWeight: "700", fontSize: 12 },
  complaintCard: { backgroundColor: "#FFFFFF", borderRadius: 15, borderWidth: 1, borderColor: "#E2E8F0", padding: 15, marginBottom: 11 },
  cardTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  cardIcon: { width: 36, height: 36, borderRadius: 11, backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
  cardTitle: { color: "#0F172A", fontSize: 15, fontWeight: "800" },
  cardReason: { color: "#475569", fontSize: 13, marginTop: 5 },
  cardMeta: { color: "#64748B", fontSize: 11, marginTop: 7 },
  detailsLink: { color: "#4F46E5", fontSize: 12, fontWeight: "700", marginTop: 12 },
  statusPill: { borderRadius: 30, paddingHorizontal: 10, paddingVertical: 5 },
  statusText: { fontSize: 11, fontWeight: "800" },
  centerState: { alignItems: "center", justifyContent: "center", padding: 40 },
  stateText: { color: "#64748B", marginTop: 10, fontSize: 13 },
  emptyCard: { alignItems: "center", backgroundColor: "#FFFFFF", borderRadius: 16, padding: 28, borderWidth: 1, borderColor: "#E2E8F0" },
  emptyTitle: { fontSize: 16, color: "#0F172A", fontWeight: "800", marginTop: 11 },
  emptyText: { color: "#64748B", fontSize: 13, textAlign: "center", lineHeight: 19, marginTop: 6 },
  modalHeader: { height: 58, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: "#E2E8F0", backgroundColor: "#FFFFFF" },
  modalTitle: { color: "#0F172A", fontSize: 17, fontWeight: "800" },
  formContent: { padding: 18, paddingBottom: 40 },
  formIntro: { color: "#64748B", lineHeight: 19, marginBottom: 16, fontSize: 13 },
  label: { color: "#1E293B", fontWeight: "700", fontSize: 13, marginTop: 13, marginBottom: 7 },
  pickerBox: { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 11, overflow: "hidden" },
  input: { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 11, paddingHorizontal: 12, paddingVertical: 11, color: "#0F172A", fontSize: 14 },
  multilineInput: { minHeight: 140, paddingTop: 12 },
  helperText: { color: "#64748B", fontSize: 11, marginTop: 5 },
  submitButton: { backgroundColor: "#4F46E5", minHeight: 50, borderRadius: 12, marginTop: 23, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9 },
  submitButtonText: { color: "#FFFFFF", fontWeight: "800", fontSize: 14 },
  disabledButton: { opacity: 0.55 },
  detailContent: { padding: 18, paddingBottom: 40 },
  detailStatusRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 15 },
  detailHeading: { fontSize: 18, fontWeight: "800", color: "#0F172A" },
  detailRow: { borderBottomWidth: 1, borderBottomColor: "#E2E8F0", paddingVertical: 11 },
  detailLabel: { color: "#64748B", fontSize: 11, fontWeight: "700", textTransform: "uppercase", marginBottom: 4 },
  detailValue: { color: "#0F172A", fontSize: 14, lineHeight: 20 },
  responseCard: { borderRadius: 14, backgroundColor: "#EEF2FF", padding: 15, marginTop: 18 },
  responseTitle: { color: "#312E81", fontWeight: "800", fontSize: 14 },
  responseText: { color: "#3730A3", fontSize: 13, lineHeight: 19, marginTop: 9 },
  responseMeta: { color: "#6366F1", fontSize: 11, marginTop: 9 },
  historyTitle: { color: "#0F172A", fontSize: 16, fontWeight: "800", marginTop: 23, marginBottom: 10 },
  historyRow: { flexDirection: "row", paddingVertical: 9 },
  timelineDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: "#4F46E5", marginTop: 4, marginRight: 11 },
  historyContent: { flex: 1 },
  historyStatus: { color: "#0F172A", fontSize: 13, fontWeight: "800" },
  historyMeta: { color: "#64748B", fontSize: 11, marginTop: 3 },
  historyResponse: { color: "#475569", fontSize: 12, marginTop: 6, lineHeight: 17 },
});

export default ComplaintUserScreen;
