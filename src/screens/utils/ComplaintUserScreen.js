import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { Picker } from "@react-native-picker/picker";
import Icon from "react-native-vector-icons/MaterialIcons";
import { useFocusEffect } from "@react-navigation/native";
import { complaintsApi } from "../../services/complaintsApi";
import colors from "./colors";
import { localDateTime, classDate, classWhen, involvesParent, partyName } from "./complaintFormat";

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

const PALETTE = {
  teal: colors?.primary || "#168779",
  tealDark: "#0F665B",
  tealSoft: "#E3F4F1",
  tealBorder: "#B4DFD7",
  bg: "#F3F7F6",
  surface: "#FFFFFF",
  surfaceAlt: "#F8FBFA",
  border: "#E2ECE9",
  text: "#17312E",
  textSecondary: "#546864",
  textMuted: "#7B8D89",
};

const STATUS_META = {
  Pending: { bg: "#FEF3C7", text: "#B45309", label: "Pending" },
  UnderReview: { bg: "#DBEAFE", text: "#1D4ED8", label: "Under Review" },
  Resolved: { bg: "#DCFCE7", text: "#15803D", label: "Resolved" },
  Rejected: { bg: "#FEE2E2", text: "#B91C1C", label: "Rejected" },
};

const getStatusMeta = (value) => STATUS_META[value] || STATUS_META.Pending;


const ComplaintUserScreen = ({ navigation, role }) => {
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;
  const isParent = role === "Parent";
  const tabs = isParent ? ["Submit", "Submitted", "Received", "Children"] : ["Submit", "Submitted", "Received"];

  const [tab, setTab] = useState("Submit");
  const [lists, setLists] = useState({ Submitted: [], Received: [], Children: [] });
  const [people, setPeople] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [statusFilter, setStatusFilter] = useState("");
  const [roleFilter, setRoleFilter] = useState("");

  const [detailVisible, setDetailVisible] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedComplaint, setSelectedComplaint] = useState(null);
  const [history, setHistory] = useState([]);
  const [editing, setEditing] = useState(null);

  const [selectedPersonId, setSelectedPersonId] = useState("");
  const [selectedRequestId, setSelectedRequestId] = useState("");
  const [reason, setReason] = useState("");
  const [otherReason, setOtherReason] = useState("");
  const [description, setDescription] = useState("");

  const otherRole = role === "Tutor" ? "Student or Parent" : "Tutor";
  const accent = PALETTE.teal;

  const loadScreen = useCallback(async (showSpinner = true) => {
    try {
      if (showSpinner) setLoading(true);
      const [eligible, mine, received, children] = await Promise.all([
        complaintsApi.eligiblePeople(),
        complaintsApi.myComplaints(),
        complaintsApi.received(),
        isParent ? complaintsApi.children() : Promise.resolve({ data: [] }),
      ]);
      const rows = response => (Array.isArray(response?.data) ? response.data : []);
      setPeople(rows(eligible));
      setLists({ Submitted: rows(mine), Received: rows(received), Children: rows(children) });
    } catch (error) {
      Alert.alert("Unable to load complaints", error?.message || "Please try again.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isParent]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadScreen(false);
  }, [loadScreen]);

  useFocusEffect(
    useCallback(() => {
      loadScreen(true);
    }, [loadScreen])
  );

  const chooseTab = (next) => {
    setTab(next);
    setStatusFilter("");
    setRoleFilter("");
  };

  const resetForm = () => {
    setSelectedPersonId("");
    setSelectedRequestId("");
    setReason("");
    setOtherReason("");
    setDescription("");
  };

  const personOf = (userId) => people.find((person) => String(person.user_id) === String(userId));
  const selectedPerson = personOf(editing ? editing.accused_user_id : selectedPersonId);
  const classRequired = editing ? involvesParent(editing) : isParent || selectedPerson?.role === "Parent";

  const formProblem = () => {
    if (!editing && !selectedPersonId) return "Please select who the complaint is about.";
    if (classRequired && !selectedRequestId) return "Please select the class this complaint is about.";
    if (!reason) return "Choose a complaint reason to continue.";
    if (reason === "Other" && !otherReason.trim()) return "Please specify the complaint reason.";
    if (description.trim().length < 10) return "Description must be at least 10 characters.";
    return null;
  };

  const formBody = () => ({
    related_request_id: selectedRequestId ? Number(selectedRequestId) : null,
    complaint_reason: reason,
    other_reason: reason === "Other" ? otherReason.trim() : null,
    complaint_description: description.trim(),
  });

  const submitComplaint = () => {
    const problem = formProblem();
    if (problem) {
      Alert.alert("Complaint", problem);
      return;
    }
    Alert.alert(
      "Submit complaint?",
      "Admin will review your complaint. The person it is about can also see it, including your name and description. Submitting does not automatically penalize them.",
      [
        { text: "Review", style: "cancel" },
        {
          text: "Submit",
          onPress: async () => {
            if (submitting) return;
            setSubmitting(true);
            try {
              const result = await complaintsApi.submit({
                accused_user_id: Number(selectedPersonId),
                ...formBody(),
              });
              resetForm();
              await loadScreen(false);
              chooseTab("Submitted");
              Alert.alert("Complaint submitted", result.message || "Complaint submitted successfully.");
            } catch (error) {
              Alert.alert("Could not submit complaint", error?.message || "Please try again.");
            } finally {
              setSubmitting(false);
            }
          },
        },
      ]
    );
  };

  const startEdit = (complaint) => {
    const requests = personOf(complaint.accused_user_id)?.requests || [];
    const current = requests.some((r) => r.request_id === complaint.related_request_id);
    setDetailVisible(false);
    setSelectedRequestId(current ? String(complaint.related_request_id) : "");
    setReason(complaint.complaint_reason || "");
    setOtherReason(complaint.other_reason || "");
    setDescription(complaint.complaint_description || "");
    setEditing(complaint);
  };

  const closeEdit = () => {
    if (submitting) return;
    setEditing(null);
    resetForm();
  };

  const saveEdit = async () => {
    const problem = formProblem();
    if (problem) {
      Alert.alert("Complaint", problem);
      return;
    }
    setSubmitting(true);
    try {
      const result = await complaintsApi.update(editing.complaint_id, formBody());
      setEditing(null);
      resetForm();
      await loadScreen(false);
      Alert.alert("Complaint", result.message || "Complaint updated.");
    } catch (error) {
      Alert.alert("Unable to update complaint", error?.message || "Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDelete = (complaint) => {
    Alert.alert(
      "Delete complaint?",
      `Complaint #${complaint.complaint_id} will be removed from your list and from the other person. Admin keeps a record of it. This cannot be undone.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              const result = await complaintsApi.remove(complaint.complaint_id);
              setDetailVisible(false);
              Alert.alert("Complaint", result.message || "Complaint deleted.");
            } catch (error) {
              Alert.alert("Unable to delete", error?.message || "Please try again.");
            }
            await loadScreen(false);
          },
        },
      ]
    );
  };

  const openDetails = async (item) => {
    setDetailVisible(true);
    setDetailLoading(true);
    setSelectedComplaint(null);
    setHistory([]);
    try {
      const response = await complaintsApi.myComplaint(item.complaint_id);
      setSelectedComplaint(response?.complaint || null);
      setHistory(Array.isArray(response?.history) ? response.history : []);
    } catch (error) {
      setDetailVisible(false);
      Alert.alert("Unable to load complaint", error?.message || "Please try again.");
    } finally {
      setDetailLoading(false);
    }
  };

  const renderStatus = (status) => {
    const meta = getStatusMeta(status);
    return (
      <View style={[styles.statusPill, { backgroundColor: meta.bg }]}>
        <View style={[styles.statusDot, { backgroundColor: meta.text }]} />
        <Text style={[styles.statusText, { color: meta.text }]}>{meta.label}</Text>
      </View>
    );
  };

  const action = (icon, label, onPress, color = accent) => (
    <TouchableOpacity style={styles.action} onPress={onPress} accessibilityRole="button">
      <Icon name={icon} size={17} color={color} />
      <Text style={[styles.actionText, { color }]}>{label}</Text>
    </TouchableOpacity>
  );

  const renderComplaint = (item) => (
    <View
      key={item.complaint_id}
      style={[
        styles.complaintCard,
        isTablet && styles.responsiveContainer,
        { borderLeftColor: getStatusMeta(item.status).text },
      ]}
    >
      <View style={styles.cardTop}>
        <Text style={styles.cardTitle}>Complaint #{item.complaint_id}</Text>
        {renderStatus(item.status)}
      </View>
      <Text style={styles.cardMeta}>
        By: {partyName(item, "complainant")} ({item.complainant_role})
      </Text>
      <Text style={styles.cardMeta}>
        Against: {partyName(item, "accused")} ({item.accused_role || "Admin"})
      </Text>
      {involvesParent(item) && item.student_name ? (
        <Text style={styles.cardMeta}>Student: {item.student_name}</Text>
      ) : null}
      <Text style={styles.cardReason}>Reason: {item.other_reason || item.complaint_reason}</Text>
      <Text style={styles.cardMeta} numberOfLines={2}>{item.complaint_description}</Text>
      <Text style={styles.cardMeta}>{localDateTime(item.created_at)}</Text>
      <View style={styles.actionRow}>
        {action("visibility", "View Details", () => openDetails(item))}
        {item.can_edit ? action("edit", "Edit", () => startEdit(item)) : null}
        {item.can_delete ? action("delete-outline", "Delete", () => confirmDelete(item), "#B91C1C") : null}
      </View>
    </View>
  );

  const renderForm = () => (
    <View style={[styles.formCard, isTablet && styles.modalContainer]}>
      {editing ? (
        <Text style={styles.formIntro}>
          Complaint #{editing.complaint_id} against {partyName(editing, "accused")}
        </Text>
      ) : (
        <>
          <Text style={styles.label}>Who is it about? *</Text>
          <View style={styles.pickerBox}>
            <Picker
              selectedValue={selectedPersonId}
              onValueChange={(value) => {
                setSelectedPersonId(String(value || ""));
                setSelectedRequestId("");
              }}
            >
              <Picker.Item label={`Choose a ${otherRole.toLowerCase()}…`} value="" />
              {people.map((person) => (
                <Picker.Item
                  key={person.user_id}
                  label={`${person.full_name || "Unknown"} (${person.role})`}
                  value={String(person.user_id)}
                />
              ))}
            </Picker>
          </View>
          {!people.length && !loading && (
            <Text style={styles.helperText}>
              No eligible {otherRole.toLowerCase()} was found from your existing or previous classes.
            </Text>
          )}
        </>
      )}

      {selectedPerson || editing ? (
        <>
          <Text style={styles.label}>
            Related class / course {classRequired ? "*" : "(optional)"}
          </Text>
          <View style={styles.pickerBox}>
            <Picker
              selectedValue={selectedRequestId}
              onValueChange={(value) => setSelectedRequestId(String(value || ""))}
            >
              <Picker.Item
                label={classRequired ? "Select the class" : "General Complaint / No Specific Class"}
                value=""
              />
              {(selectedPerson?.requests || []).map((item) => (
                <Picker.Item
                  key={item.request_id}
                  value={String(item.request_id)}
                  label={`${item.course_name || "Course"} - ${classDate(item.class_date)}`}
                />
              ))}
            </Picker>
          </View>
        </>
      ) : null}

      <Text style={styles.label}>Complaint reason *</Text>
      <View style={styles.pickerBox}>
        <Picker
          selectedValue={reason}
          onValueChange={(value) => {
            setReason(value);
            if (value !== "Other") setOtherReason("");
          }}
        >
          <Picker.Item label="Choose a reason…" value="" />
          {REASONS.map((value) => (
            <Picker.Item key={value} label={value} value={value} />
          ))}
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
            placeholderTextColor={PALETTE.textMuted}
            maxLength={200}
          />
          <Text style={styles.helperRight}>{otherReason.length}/200</Text>
        </>
      )}

      <Text style={styles.label}>Complaint description *</Text>
      <TextInput
        value={description}
        onChangeText={setDescription}
        style={[styles.input, styles.multilineInput]}
        placeholder="Describe what happened, including relevant dates or context. Avoid sharing unnecessary sensitive information."
        placeholderTextColor={PALETTE.textMuted}
        multiline
        textAlignVertical="top"
        maxLength={4000}
      />
      <View style={styles.helperRow}>
        <Text style={styles.helperText}>At least 10 characters</Text>
        <Text style={styles.helperText}>{description.length}/4000</Text>
      </View>

      <TouchableOpacity
        style={[styles.submitButton, { backgroundColor: accent }, submitting && styles.disabledButton]}
        onPress={editing ? saveEdit : submitComplaint}
        disabled={submitting}
        activeOpacity={0.84}
        accessibilityRole="button"
      >
        {submitting ? (
          <ActivityIndicator size="small" color={PALETTE.surface} />
        ) : (
          <Icon name={editing ? "save" : "send"} size={19} color={PALETTE.surface} />
        )}
        <Text style={styles.submitButtonText}>
          {submitting ? "Please wait…" : editing ? "Save Changes" : "Submit for Admin Review"}
        </Text>
      </TouchableOpacity>
    </View>
  );

  const renderList = () => {
    const all = lists[tab];
    const sides = tab === "Submitted" ? ["accused"] : tab === "Received" ? ["complainant"] : ["complainant", "accused"];
    const shown = all.filter(
      (c) =>
        (!statusFilter || c.status === statusFilter) &&
        (!roleFilter || sides.some((side) => c[`${side}_role`] === roleFilter))
    );
    const count = (status) => all.filter((c) => c.status === status).length;
    const empty = {
      Submitted: "You have not submitted any complaints yet.",
      Received: "No complaints have been submitted against you.",
      Children: "No complaints involve your children.",
    }[tab];
    return (
      <>
        {all.length > 0 && (
          <View style={[styles.summaryStrip, isTablet && styles.responsiveContainer]}>
            <SummaryTile label="Pending" value={count("Pending")} color="#B45309" />
            <SummaryTile label="Review" value={count("UnderReview")} color="#1D4ED8" />
            <SummaryTile label="Resolved" value={count("Resolved")} color="#15803D" />
            <SummaryTile label="Rejected" value={count("Rejected")} color="#B91C1C" />
          </View>
        )}
        <View style={[styles.filterRow, isTablet && styles.responsiveContainer]}>
          <View style={[styles.pickerBox, styles.filterBox]}>
            <Picker selectedValue={statusFilter} onValueChange={setStatusFilter}>
              <Picker.Item label="All statuses" value="" />
              {Object.keys(STATUS_META).map((value) => (
                <Picker.Item key={value} label={STATUS_META[value].label} value={value} />
              ))}
            </Picker>
          </View>
          <View style={[styles.pickerBox, styles.filterBox]}>
            <Picker selectedValue={roleFilter} onValueChange={setRoleFilter}>
              <Picker.Item label="All roles" value="" />
              {["Student", "Tutor", "Parent"].map((value) => (
                <Picker.Item key={value} label={value} value={value} />
              ))}
            </Picker>
          </View>
        </View>
        {shown.length ? (
          shown.map(renderComplaint)
        ) : (
          <View style={[styles.stateCard, isTablet && styles.responsiveContainer]}>
            <View style={styles.emptyIconCircle}>
              <Icon name="task-alt" size={32} color={accent} />
            </View>
            <Text style={styles.emptyText}>
              {all.length ? "No complaints match these filters." : empty}
            </Text>
          </View>
        )}
      </>
    );
  };

  const modalHeader = (title, onClose, icon) => (
    <View style={styles.modalHeader}>
      <View style={[styles.modalHeaderInner, isTablet && styles.modalContainer]}>
        <TouchableOpacity onPress={onClose} style={styles.headerIcon} accessibilityRole="button" accessibilityLabel="Close">
          <Icon name={icon} size={21} color={PALETTE.text} />
        </TouchableOpacity>
        <Text style={styles.modalTitle}>{title}</Text>
        <View style={styles.headerSpacer} />
      </View>
    </View>
  );

  const parties = selectedComplaint;

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor={PALETTE.surface} />

      {/* Header */}
      <View style={styles.header}>
        <View style={[styles.headerInner, isTablet && styles.responsiveContainer]}>
          <TouchableOpacity
            style={styles.headerIcon}
            onPress={() => navigation.goBack()}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Icon name="arrow-back" size={21} color={PALETTE.text} />
          </TouchableOpacity>
          <View style={styles.headerTitleWrap}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              Complaints
            </Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {role} support and case history
            </Text>
          </View>
          <TouchableOpacity
            style={styles.headerIcon}
            onPress={handleRefresh}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel="Refresh complaints"
          >
            <Icon name="refresh" size={21} color={accent} />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.tabBar}>
        {tabs.map((name) => (
          <TouchableOpacity
            key={name}
            style={[styles.tab, tab === name && styles.tabActive]}
            onPress={() => chooseTab(name)}
            accessibilityRole="tab"
          >
            <Text style={[styles.tabText, tab === name && styles.tabTextActive]}>{name}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.flex1}>
        <ScrollView
          contentContainerStyle={[styles.content, isTablet && styles.contentTablet]}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={accent} colors={[accent]} />
          }
        >
          {loading ? (
            <View style={[styles.stateCard, isTablet && styles.responsiveContainer]}>
              <ActivityIndicator size="large" color={accent} />
              <Text style={styles.stateText}>Loading complaints…</Text>
            </View>
          ) : tab === "Submit" ? (
            <>
              <View style={[styles.introCard, isTablet && styles.responsiveContainer]}>
                <View style={styles.introIcon}>
                  <Icon name="support-agent" size={26} color={accent} />
                </View>
                <View style={styles.introCopy}>
                  <Text style={styles.introTitle}>Need Admin support?</Text>
                  <Text style={styles.introText}>
                    Submit a complaint about a {otherRole.toLowerCase()}{" "}
                    {isParent ? "who has taught your child" : "you have studied or worked with"}. Admin
                    reviews every case; submitting does not automatically penalize anyone.
                  </Text>
                </View>
              </View>
              {editing ? null : renderForm()}
            </>
          ) : (
            renderList()
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Edit Modal */}
      <Modal visible={!!editing} animationType="slide" onRequestClose={closeEdit}>
        <SafeAreaView style={styles.modalSafe}>
          {modalHeader("Edit Complaint", closeEdit, "close")}
          <ScrollView
            contentContainerStyle={[styles.formContent, isTablet && styles.modalScrollTablet]}
            keyboardShouldPersistTaps="handled"
          >
            {editing ? renderForm() : null}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Detail Modal */}
      <Modal visible={detailVisible} animationType="slide" onRequestClose={() => setDetailVisible(false)}>
        <SafeAreaView style={styles.modalSafe}>
          {modalHeader("Complaint Details", () => setDetailVisible(false), "arrow-back")}
          {detailLoading ? (
            <View style={styles.centerState}>
              <ActivityIndicator size="large" color={accent} />
              <Text style={styles.stateText}>Loading details…</Text>
            </View>
          ) : parties ? (
            <ScrollView contentContainerStyle={[styles.detailContent, isTablet && styles.modalScrollTablet]}>
              <View style={[styles.detailCard, isTablet && styles.modalContainer]}>
                <View style={styles.detailStatusRow}>
                  <Text style={styles.detailHeading}>Case #{parties.complaint_id}</Text>
                  {renderStatus(parties.status)}
                </View>

                <Detail label="Complainant" value={`${partyName(parties, "complainant")} (${parties.complainant_role})`} />
                <Detail label="Against" value={`${partyName(parties, "accused")} (${parties.accused_role || "Admin"})`} />
                {involvesParent(parties) ? (
                  <Detail label="Related student" value={parties.student_name || "Not recorded"} />
                ) : null}
                <Detail label="Reason" value={parties.complaint_reason} />
                {parties.other_reason ? <Detail label="Other reason" value={parties.other_reason} /> : null}
                <Detail label="Description" value={parties.complaint_description} />
                <Detail label="Related course" value={parties.course_name || "General Complaint"} />
                {parties.related_request_id ? <Detail label="Related class" value={classWhen(parties)} /> : null}
                <Detail label="Submitted" value={localDateTime(parties.created_at)} />
                <Detail label="Last updated" value={localDateTime(parties.updated_at)} />
                {parties.resolved_at ? <Detail label="Resolved" value={localDateTime(parties.resolved_at)} /> : null}

                <View style={styles.actionRow}>
                  {parties.can_edit ? action("edit", "Edit Complaint", () => startEdit(parties)) : null}
                  {parties.can_delete
                    ? action("delete-outline", "Delete Complaint", () => confirmDelete(parties), "#B91C1C")
                    : null}
                </View>

                <View style={styles.responseCard}>
                  <View style={styles.responseTitleRow}>
                    <Icon name="admin-panel-settings" size={18} color={PALETTE.tealDark} />
                    <Text style={styles.responseTitle}>Admin Response</Text>
                  </View>
                  <Text style={styles.responseText}>
                    {parties.admin_response || "Admin has not responded yet."}
                  </Text>
                  {parties.reviewed_by_name ? (
                    <Text style={styles.responseMeta}>Reviewed by {parties.reviewed_by_name}</Text>
                  ) : null}
                </View>

                <Text style={styles.historyTitle}>Complaint History</Text>
                {history.length ? (
                  history.map((item, idx) => {
                    const edited = item.previous_status === item.new_status && item.changed_by_role !== "Admin";
                    return (
                      <View style={styles.historyRow} key={item.history_id}>
                        <View style={styles.timelineCol}>
                          <View style={[styles.timelineDot, { backgroundColor: accent }]} />
                          {idx < history.length - 1 && <View style={styles.timelineLine} />}
                        </View>
                        <View style={styles.historyContent}>
                          <Text style={styles.historyStatus}>
                            {edited ? "Edited" : getStatusMeta(item.new_status).label}
                          </Text>
                          <Text style={styles.historyMeta}>
                            {item.changed_by_role} · {item.changed_by_name || "Account"} ·{" "}
                            {localDateTime(item.created_at)}
                          </Text>
                          {item.admin_response ? (
                            <Text style={styles.historyResponse}>{item.admin_response}</Text>
                          ) : null}
                        </View>
                      </View>
                    );
                  })
                ) : (
                  <Text style={styles.helperText}>No status history yet.</Text>
                )}
              </View>
            </ScrollView>
          ) : null}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
};

function SummaryTile({ label, value, color }) {
  return (
    <View style={styles.summaryTile}>
      <Text style={[styles.summaryValue, { color }]}>{value}</Text>
      <Text style={styles.summaryLabel} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const Detail = ({ label, value }) => (
  <View style={styles.detailRow}>
    <Text style={styles.detailLabel}>{label}</Text>
    <Text style={styles.detailValue}>{value || "—"}</Text>
  </View>
);

const styles = StyleSheet.create({
  tabBar: { flexDirection: "row", backgroundColor: PALETTE.surface, borderBottomWidth: 1, borderBottomColor: PALETTE.border },
  tab: { flex: 1, alignItems: "center", paddingVertical: 11, borderBottomWidth: 2, borderBottomColor: "transparent" },
  tabActive: { borderBottomColor: PALETTE.teal },
  tabText: { fontSize: 13, fontWeight: "600", color: PALETTE.textMuted },
  tabTextActive: { color: PALETTE.teal },
  filterRow: { flexDirection: "row", gap: 8 },
  filterBox: { flex: 1 },
  actionRow: { flexDirection: "row", flexWrap: "wrap", gap: 16, marginTop: 10 },
  action: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 4 },
  actionText: { fontSize: 13, fontWeight: "700" },
  flex1: { flex: 1 },
  safeArea: { flex: 1, backgroundColor: PALETTE.bg },
  modalSafe: { flex: 1, backgroundColor: PALETTE.bg },
  responsiveContainer: {
    width: "100%",
    maxWidth: 740,
    alignSelf: "center",
  },
  modalContainer: {
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: PALETTE.surface,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.border,
  },
  headerInner: { flexDirection: "row", alignItems: "center" },
  headerIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: PALETTE.surfaceAlt,
    borderWidth: 1,
    borderColor: PALETTE.border,
    alignItems: "center",
    justifyContent: "center",
  },
  headerSpacer: { width: 38 },
  headerTitleWrap: { flex: 1, marginHorizontal: 12 },
  headerTitle: {
    fontSize: 19,
    fontWeight: "800",
    color: PALETTE.text,
    letterSpacing: -0.2,
  },
  headerSubtitle: { fontSize: 12, color: PALETTE.textMuted, marginTop: 2 },
  content: { padding: 16, paddingBottom: 36, flexGrow: 1 },
  contentTablet: { alignItems: "center" },
  introCard: {
    borderRadius: 16,
    padding: 15,
    backgroundColor: PALETTE.tealSoft,
    borderWidth: 1,
    borderColor: PALETTE.tealBorder,
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 12,
  },
  introIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: PALETTE.surface,
    borderWidth: 1,
    borderColor: PALETTE.tealBorder,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  introCopy: { flex: 1 },
  introTitle: {
    color: PALETTE.tealDark,
    fontSize: 15,
    fontWeight: "800",
    marginBottom: 4,
  },
  introText: { color: PALETTE.textSecondary, fontSize: 12.5, lineHeight: 18 },
  launchButton: {
    borderRadius: 12,
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginBottom: 14,
  },
  launchButtonText: {
    color: PALETTE.surface,
    fontWeight: "800",
    fontSize: 14.5,
  },
  summaryStrip: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 16,
  },
  summaryTile: {
    flex: 1,
    backgroundColor: PALETTE.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: PALETTE.border,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: "center",
  },
  summaryValue: {
    fontSize: 16,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  summaryLabel: {
    fontSize: 11,
    color: PALETTE.textMuted,
    fontWeight: "600",
    marginTop: 2,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  sectionTitle: { color: PALETTE.text, fontSize: 18, fontWeight: "800" },
  sectionSubtitle: { color: PALETTE.textMuted, fontSize: 12, marginTop: 2 },
  smallRefresh: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: PALETTE.surface,
    borderWidth: 1,
    borderColor: PALETTE.border,
  },
  smallRefreshText: { fontWeight: "700", fontSize: 12 },
  complaintCard: {
    backgroundColor: PALETTE.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: PALETTE.border,
    borderLeftWidth: 4,
    padding: 15,
    marginBottom: 12,
    shadowColor: "#0F2925",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  cardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  cardIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: PALETTE.tealSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  cardTitle: { color: PALETTE.text, fontSize: 15.5, fontWeight: "800" },
  cardReason: {
    color: PALETTE.textSecondary,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 4,
  },
  cardMeta: {
    color: PALETTE.textMuted,
    fontSize: 11.5,
    marginTop: 6,
    fontVariant: ["tabular-nums"],
  },
  cardFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: PALETTE.border,
  },
  detailsLink: { fontSize: 12.5, fontWeight: "700" },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 11.5, fontWeight: "700" },
  centerState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 40,
  },
  stateText: { color: PALETTE.textMuted, marginTop: 10, fontSize: 13 },
  stateCard: {
    alignItems: "center",
    backgroundColor: PALETTE.surface,
    borderRadius: 16,
    padding: 28,
    borderWidth: 1,
    borderColor: PALETTE.border,
  },
  emptyIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: PALETTE.tealSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    fontSize: 16,
    color: PALETTE.text,
    fontWeight: "800",
    marginTop: 12,
  },
  emptyText: {
    color: PALETTE.textMuted,
    fontSize: 13,
    textAlign: "center",
    lineHeight: 19,
    marginTop: 6,
    maxWidth: 320,
  },
  modalHeader: {
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.border,
    backgroundColor: PALETTE.surface,
  },
  modalHeaderInner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  modalTitle: { color: PALETTE.text, fontSize: 17, fontWeight: "800" },
  formContent: { padding: 16, paddingBottom: 40 },
  modalScrollTablet: { alignItems: "center" },
  formCard: {
    backgroundColor: PALETTE.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: PALETTE.border,
    padding: 18,
  },
  formIntro: {
    color: PALETTE.textSecondary,
    lineHeight: 19,
    marginBottom: 8,
    fontSize: 13,
  },
  label: {
    color: PALETTE.text,
    fontWeight: "700",
    fontSize: 13,
    marginTop: 14,
    marginBottom: 6,
  },
  pickerBox: {
    backgroundColor: PALETTE.surfaceAlt,
    borderWidth: 1,
    borderColor: PALETTE.border,
    borderRadius: 12,
    overflow: "hidden",
  },
  input: {
    backgroundColor: PALETTE.surfaceAlt,
    borderWidth: 1,
    borderColor: PALETTE.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    color: PALETTE.text,
    fontSize: 14,
  },
  multilineInput: { minHeight: 136, paddingTop: 12 },
  helperRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 5,
  },
  helperText: {
    color: PALETTE.textMuted,
    fontSize: 11.5,
    marginTop: 5,
    fontVariant: ["tabular-nums"],
  },
  helperRight: {
    color: PALETTE.textMuted,
    fontSize: 11.5,
    marginTop: 5,
    textAlign: "right",
    fontVariant: ["tabular-nums"],
  },
  submitButton: {
    minHeight: 48,
    borderRadius: 12,
    marginTop: 22,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  submitButtonText: {
    color: PALETTE.surface,
    fontWeight: "800",
    fontSize: 14.5,
  },
  disabledButton: { opacity: 0.55 },
  detailContent: { padding: 16, paddingBottom: 40 },
  detailCard: {
    backgroundColor: PALETTE.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: PALETTE.border,
    padding: 18,
  },
  detailStatusRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 14,
    gap: 10,
  },
  detailHeading: { fontSize: 18, fontWeight: "800", color: PALETTE.text },
  detailRow: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: PALETTE.border,
    paddingVertical: 11,
  },
  detailLabel: {
    color: PALETTE.textMuted,
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.4,
    marginBottom: 3,
  },
  detailValue: { color: PALETTE.text, fontSize: 14, lineHeight: 20 },
  responseCard: {
    borderRadius: 14,
    backgroundColor: PALETTE.tealSoft,
    borderWidth: 1,
    borderColor: PALETTE.tealBorder,
    padding: 15,
    marginTop: 18,
  },
  responseTitleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  responseTitle: { color: PALETTE.tealDark, fontWeight: "800", fontSize: 14 },
  responseText: {
    color: PALETTE.text,
    fontSize: 13.5,
    lineHeight: 20,
    marginTop: 8,
  },
  responseMeta: {
    color: PALETTE.textSecondary,
    fontSize: 11.5,
    marginTop: 8,
    fontWeight: "600",
  },
  historyTitle: {
    color: PALETTE.text,
    fontSize: 16,
    fontWeight: "800",
    marginTop: 22,
    marginBottom: 12,
  },
  historyRow: { flexDirection: "row" },
  timelineCol: { width: 22, alignItems: "center" },
  timelineDot: { width: 10, height: 10, borderRadius: 5, marginTop: 4 },
  timelineLine: {
    flex: 1,
    width: 2,
    backgroundColor: PALETTE.border,
    marginVertical: 4,
  },
  historyContent: { flex: 1, paddingBottom: 14, paddingLeft: 6 },
  historyStatus: { color: PALETTE.text, fontSize: 13.5, fontWeight: "800" },
  historyMeta: {
    color: PALETTE.textMuted,
    fontSize: 11.5,
    marginTop: 2,
    fontVariant: ["tabular-nums"],
  },
  historyResponse: {
    color: PALETTE.textSecondary,
    fontSize: 12.5,
    marginTop: 6,
    lineHeight: 18,
    backgroundColor: PALETTE.surfaceAlt,
    borderRadius: 8,
    padding: 8,
    borderWidth: 1,
    borderColor: PALETTE.border,
  },
});

export default ComplaintUserScreen;
















































// import React, { useCallback, useMemo, useState } from "react";
// import {
//   ActivityIndicator,
//   Alert,
//   Modal,
//   RefreshControl,
//   SafeAreaView,
//   ScrollView,
//   StatusBar,
//   StyleSheet,
//   Text,
//   TextInput,
//   TouchableOpacity,
//   View,
// } from "react-native";
// import { Picker } from "@react-native-picker/picker";
// import Icon from "react-native-vector-icons/MaterialIcons";
// import { useFocusEffect } from "@react-navigation/native";
// import { complaintsApi } from "../../services/complaintsApi";
// import colors from "./colors";

// const REASONS = [
//   "Misbehavior / Misconduct",
//   "Unprofessional Behavior",
//   "Payment Issues",
//   "Attendance Issues",
//   "Harassment / Inappropriate Behavior",
//   "Violation of Terms and Conditions",
//   "Communication Issues",
//   "Other",
// ];

// const STATUS_COLORS = {
//   Pending: { bg: "#FEF3C7", text: "#92400E" },
//   UnderReview: { bg: "#DBEAFE", text: "#1D4ED8" },
//   Resolved: { bg: "#DCFCE7", text: "#166534" },
//   Rejected: { bg: "#FEE2E2", text: "#B91C1C" },
// };

// const formatStatus = value =>
//   value === "UnderReview" ? "Under Review" : value || "Pending";

// const formatDate = value => {
//   if (!value) return "—";
//   const date = String(value).replace("T", " ");
//   return date.length > 16 ? date.slice(0, 16) : date;
// };

// const ComplaintUserScreen = ({ navigation, role }) => {
//   const [complaints, setComplaints] = useState([]);
//   const [people, setPeople] = useState([]);
//   const [loading, setLoading] = useState(true);
//   const [refreshing, setRefreshing] = useState(false);
//   const [submitting, setSubmitting] = useState(false);
//   const [formVisible, setFormVisible] = useState(false);
//   const [detailVisible, setDetailVisible] = useState(false);
//   const [detailLoading, setDetailLoading] = useState(false);
//   const [selectedComplaint, setSelectedComplaint] = useState(null);
//   const [history, setHistory] = useState([]);
//   const [selectedPersonId, setSelectedPersonId] = useState("");
//   const [selectedRequestId, setSelectedRequestId] = useState("");
//   const [reason, setReason] = useState("");
//   const [otherReason, setOtherReason] = useState("");
//   const [description, setDescription] = useState("");

//   const otherRole = role === "Tutor" ? "Student" : "Tutor";
//   const accent = colors?.primary || "#4F46E5";
//   const selectedPerson = useMemo(
//     () => people.find(person => String(person.user_id) === selectedPersonId),
//     [people, selectedPersonId],
//   );

//   const loadScreen = useCallback(async (showSpinner = true) => {
//     try {
//       if (showSpinner) setLoading(true);
//       const [peopleResponse, complaintResponse] = await Promise.all([
//         complaintsApi.eligiblePeople(),
//         complaintsApi.myComplaints(),
//       ]);
//       setPeople(Array.isArray(peopleResponse.data) ? peopleResponse.data : []);
//       setComplaints(Array.isArray(complaintResponse.data) ? complaintResponse.data : []);
//     } catch (error) {
//       Alert.alert("Unable to load complaints", error?.message || "Please try again.");
//     } finally {
//       setLoading(false);
//       setRefreshing(false);
//     }
//   }, []);

//   useFocusEffect(
//     useCallback(() => {
//       loadScreen();
//     }, [loadScreen]),
//   );

//   const resetForm = () => {
//     setSelectedPersonId("");
//     setSelectedRequestId("");
//     setReason("");
//     setOtherReason("");
//     setDescription("");
//   };

//   const openForm = () => {
//     resetForm();
//     setFormVisible(true);
//   };

//   const submitComplaint = async () => {
//     if (!selectedPersonId) {
//       Alert.alert("Select a user", `Choose the ${otherRole.toLowerCase()} you are complaining about.`);
//       return;
//     }
//     if (!reason) {
//       Alert.alert("Select a reason", "Choose a complaint reason to continue.");
//       return;
//     }
//     if (reason === "Other" && !otherReason.trim()) {
//       Alert.alert("Specify the reason", "Enter a short reason when you select Other.");
//       return;
//     }
//     if (description.trim().length < 10) {
//       Alert.alert("Add more detail", "Description must be at least 10 characters.");
//       return;
//     }

//     Alert.alert(
//       "Submit complaint?",
//       "Your complaint will be sent to an Admin for review. Submitting a complaint does not automatically penalize the other user.",
//       [
//         { text: "Review", style: "cancel" },
//         {
//           text: "Submit",
//           onPress: async () => {
//             if (submitting) return;
//             setSubmitting(true);
//             try {
//               await complaintsApi.submit({
//                 accused_user_id: Number(selectedPersonId),
//                 related_request_id: selectedRequestId ? Number(selectedRequestId) : null,
//                 complaint_reason: reason,
//                 other_reason: reason === "Other" ? otherReason.trim() : null,
//                 complaint_description: description.trim(),
//               });
//               setFormVisible(false);
//               resetForm();
//               await loadScreen(false);
//               Alert.alert("Complaint submitted", "Your complaint is now Pending and available to the Admin team.");
//             } catch (error) {
//               Alert.alert("Could not submit complaint", error?.message || "Please try again.");
//             } finally {
//               setSubmitting(false);
//             }
//           },
//         },
//       ],
//     );
//   };

//   const openDetails = async item => {
//     setDetailVisible(true);
//     setDetailLoading(true);
//     setSelectedComplaint(null);
//     setHistory([]);
//     try {
//       const response = await complaintsApi.myComplaint(item.complaint_id);
//       setSelectedComplaint(response.complaint);
//       setHistory(Array.isArray(response.history) ? response.history : []);
//     } catch (error) {
//       setDetailVisible(false);
//       Alert.alert("Unable to load complaint", error?.message || "Please try again.");
//     } finally {
//       setDetailLoading(false);
//     }
//   };

//   const renderStatus = status => {
//     const palette = STATUS_COLORS[status] || STATUS_COLORS.Pending;
//     return (
//       <View style={[styles.statusPill, { backgroundColor: palette.bg }]}>
//         <Text style={[styles.statusText, { color: palette.text }]}>{formatStatus(status)}</Text>
//       </View>
//     );
//   };

//   const renderComplaint = item => (
//     <TouchableOpacity
//       key={item.complaint_id}
//       style={styles.complaintCard}
//       onPress={() => openDetails(item)}
//       activeOpacity={0.82}
//     >
//       <View style={styles.cardTop}>
//         <View style={styles.cardIcon}>
//           <Icon name="report-problem" size={20} color={accent} />
//         </View>
//         {renderStatus(item.status)}
//       </View>
//       <Text style={styles.cardTitle}>{item.accused_name || otherRole}</Text>
//       <Text style={styles.cardReason} numberOfLines={2}>
//         {item.complaint_reason === "Other" ? item.other_reason : item.complaint_reason}
//       </Text>
//       <Text style={styles.cardMeta}>
//         {item.course_name ? `${item.course_name} · ` : ""}{formatDate(item.created_at)}
//       </Text>
//       <Text style={styles.detailsLink}>View details and Admin response  ›</Text>
//     </TouchableOpacity>
//   );

//   return (
//     <SafeAreaView style={styles.safeArea}>
//       <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />
//       <View style={styles.header}>
//         <TouchableOpacity style={styles.headerIcon} onPress={() => navigation.goBack()} accessibilityLabel="Go back">
//           <Icon name="arrow-back" size={23} color="#0F172A" />
//         </TouchableOpacity>
//         <View style={styles.headerTitleWrap}>
//           <Text style={styles.headerTitle}>Complaints</Text>
//           <Text style={styles.headerSubtitle}>{role} support and case history</Text>
//         </View>
//         <TouchableOpacity
//           style={styles.headerIcon}
//           onPress={async () => { setRefreshing(true); await loadScreen(false); }}
//           accessibilityLabel="Refresh complaints"
//         >
//           <Icon name="refresh" size={23} color="#0F172A" />
//         </TouchableOpacity>
//       </View>

//       <ScrollView
//         contentContainerStyle={styles.content}
//         keyboardShouldPersistTaps="handled"
//         refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadScreen(false); }} tintColor={accent} />}
//       >
//         <View style={styles.introCard}>
//           <View style={styles.introIcon}><Icon name="support-agent" size={28} color={accent} /></View>
//           <View style={styles.introCopy}>
//             <Text style={styles.introTitle}>Need Admin support?</Text>
//             <Text style={styles.introText}>Submit a complaint about a {otherRole.toLowerCase()} {role === "Parent" ? "who has taught your child" : "you have studied or worked with"}. Admin will review it; submitting does not automatically penalize anyone.</Text>
//           </View>
//         </View>

//         <TouchableOpacity style={styles.launchButton} onPress={openForm} activeOpacity={0.84}>
//           <Icon name="add-circle-outline" size={21} color="#FFFFFF" />
//           <Text style={styles.launchButtonText}>Launch Complaint</Text>
//         </TouchableOpacity>

//         <View style={styles.sectionHeader}>
//           <View>
//             <Text style={styles.sectionTitle}>My complaints</Text>
//             <Text style={styles.sectionSubtitle}>{complaints.length} submitted</Text>
//           </View>
//           <TouchableOpacity onPress={() => { setRefreshing(true); loadScreen(false); }} style={styles.smallRefresh}>
//             <Icon name="sync" size={18} color={accent} />
//             <Text style={[styles.smallRefreshText, { color: accent }]}>Refresh</Text>
//           </TouchableOpacity>
//         </View>

//         {loading ? (
//           <View style={styles.centerState}><ActivityIndicator size="large" color={accent} /><Text style={styles.stateText}>Loading complaints…</Text></View>
//         ) : complaints.length ? (
//           complaints.map(renderComplaint)
//         ) : (
//           <View style={styles.emptyCard}>
//             <Icon name="task-alt" size={36} color="#94A3B8" />
//             <Text style={styles.emptyTitle}>No complaints yet</Text>
//             <Text style={styles.emptyText}>Any complaint you submit will appear here with its current status and Admin response.</Text>
//           </View>
//         )}
//       </ScrollView>

//       <Modal visible={formVisible} animationType="slide" onRequestClose={() => !submitting && setFormVisible(false)}>
//         <SafeAreaView style={styles.modalSafe}>
//           <View style={styles.modalHeader}>
//             <TouchableOpacity onPress={() => setFormVisible(false)} disabled={submitting} style={styles.headerIcon}>
//               <Icon name="close" size={23} color="#0F172A" />
//             </TouchableOpacity>
//             <Text style={styles.modalTitle}>Launch Complaint</Text>
//             <View style={styles.headerIcon} />
//           </View>
//           <ScrollView contentContainerStyle={styles.formContent} keyboardShouldPersistTaps="handled">
//             <Text style={styles.formIntro}>Choose a person connected to an existing or previous class. A related class is optional.</Text>

//             <Text style={styles.label}>Select {otherRole} *</Text>
//             <View style={styles.pickerBox}>
//               <Picker
//                 selectedValue={selectedPersonId}
//                 onValueChange={value => { setSelectedPersonId(String(value || "")); setSelectedRequestId(""); }}
//               >
//                 <Picker.Item label={`Choose a ${otherRole.toLowerCase()}…`} value="" />
//                 {people.map(person => (
//                   <Picker.Item key={person.user_id} label={person.full_name || `${otherRole} #${person.user_id}`} value={String(person.user_id)} />
//                 ))}
//               </Picker>
//             </View>
//             {!people.length && !loading && <Text style={styles.helperText}>No eligible {otherRole.toLowerCase()} was found from your existing or previous classes.</Text>}

//             <Text style={styles.label}>Related course/class (optional)</Text>
//             <View style={styles.pickerBox}>
//               <Picker selectedValue={selectedRequestId} onValueChange={value => setSelectedRequestId(String(value || ""))} enabled={!!selectedPerson}>
//                 <Picker.Item label="Not related to a specific class" value="" />
//                 {(selectedPerson?.requests || []).map(item => (
//                   <Picker.Item
//                     key={item.request_id}
//                     value={String(item.request_id)}
//                     label={`${item.course_name || "Course"} · ${item.class_date || "date n/a"} · ${item.request_status || "Class"}`}
//                   />
//                 ))}
//               </Picker>
//             </View>

//             <Text style={styles.label}>Complaint reason *</Text>
//             <View style={styles.pickerBox}>
//               <Picker selectedValue={reason} onValueChange={setReason}>
//                 <Picker.Item label="Choose a reason…" value="" />
//                 {REASONS.map(value => <Picker.Item key={value} label={value} value={value} />)}
//               </Picker>
//             </View>

//             {reason === "Other" && (
//               <>
//                 <Text style={styles.label}>Specify reason *</Text>
//                 <TextInput
//                   value={otherReason}
//                   onChangeText={setOtherReason}
//                   style={styles.input}
//                   placeholder="Briefly specify the complaint reason"
//                   maxLength={200}
//                 />
//                 <Text style={styles.helperText}>{otherReason.length}/200</Text>
//               </>
//             )}

//             <Text style={styles.label}>Complaint description *</Text>
//             <TextInput
//               value={description}
//               onChangeText={setDescription}
//               style={[styles.input, styles.multilineInput]}
//               placeholder="Describe what happened, including relevant dates or context. Avoid sharing unnecessary sensitive information."
//               multiline
//               textAlignVertical="top"
//               maxLength={4000}
//             />
//             <Text style={styles.helperText}>{description.length}/4000 · At least 10 characters</Text>

//             <TouchableOpacity style={[styles.submitButton, (submitting || !people.length) && styles.disabledButton]} onPress={submitComplaint} disabled={submitting || !people.length} activeOpacity={0.84}>
//               {submitting ? <ActivityIndicator color="#FFFFFF" /> : <Icon name="send" size={19} color="#FFFFFF" />}
//               <Text style={styles.submitButtonText}>{submitting ? "Submitting…" : "Submit for Admin review"}</Text>
//             </TouchableOpacity>
//           </ScrollView>
//         </SafeAreaView>
//       </Modal>

//       <Modal visible={detailVisible} animationType="slide" onRequestClose={() => setDetailVisible(false)}>
//         <SafeAreaView style={styles.modalSafe}>
//           <View style={styles.modalHeader}>
//             <TouchableOpacity onPress={() => setDetailVisible(false)} style={styles.headerIcon}>
//               <Icon name="arrow-back" size={23} color="#0F172A" />
//             </TouchableOpacity>
//             <Text style={styles.modalTitle}>Complaint details</Text>
//             <View style={styles.headerIcon} />
//           </View>
//           {detailLoading ? (
//             <View style={styles.centerState}><ActivityIndicator size="large" color={accent} /><Text style={styles.stateText}>Loading details…</Text></View>
//           ) : selectedComplaint ? (
//             <ScrollView contentContainerStyle={styles.detailContent}>
//               <View style={styles.detailStatusRow}>
//                 <Text style={styles.detailHeading}>Case #{selectedComplaint.complaint_id}</Text>
//                 {renderStatus(selectedComplaint.status)}
//               </View>
//               <Detail label="Submitted about" value={`${selectedComplaint.accused_name || otherRole} (${selectedComplaint.accused_role || otherRole})`} />
//               <Detail label="Reason" value={selectedComplaint.complaint_reason === "Other" ? selectedComplaint.other_reason : selectedComplaint.complaint_reason} />
//               <Detail label="Description" value={selectedComplaint.complaint_description} />
//               <Detail label="Related course" value={selectedComplaint.course_name || "Not specified"} />
//               <Detail label="Related class" value={selectedComplaint.class_date ? `${selectedComplaint.class_date} · ${selectedComplaint.class_day || ""} ${selectedComplaint.class_time || ""}` : "Not specified"} />
//               <Detail label="Submitted" value={formatDate(selectedComplaint.created_at)} />
//               <Detail label="Last updated" value={formatDate(selectedComplaint.updated_at)} />
//               {selectedComplaint.resolved_at ? <Detail label="Resolved" value={formatDate(selectedComplaint.resolved_at)} /> : null}

//               <View style={styles.responseCard}>
//                 <Text style={styles.responseTitle}><Icon name="admin-panel-settings" size={18} color="#4F46E5" />  Admin response</Text>
//                 <Text style={styles.responseText}>{selectedComplaint.admin_response || "No Admin response yet. Your complaint is in the review queue."}</Text>
//                 {selectedComplaint.reviewed_by_name ? <Text style={styles.responseMeta}>Reviewed by {selectedComplaint.reviewed_by_name}</Text> : null}
//               </View>

//               <Text style={styles.historyTitle}>Complaint history</Text>
//               {history.length ? history.map(item => (
//                 <View style={styles.historyRow} key={item.history_id}>
//                   <View style={styles.timelineDot} />
//                   <View style={styles.historyContent}>
//                     <Text style={styles.historyStatus}>{formatStatus(item.new_status)}</Text>
//                     <Text style={styles.historyMeta}>{item.changed_by_role} · {item.changed_by_name || "Account"} · {formatDate(item.created_at)}</Text>
//                     {item.admin_response ? <Text style={styles.historyResponse}>{item.admin_response}</Text> : null}
//                   </View>
//                 </View>
//               )) : <Text style={styles.helperText}>No status history yet.</Text>}
//             </ScrollView>
//           ) : null}
//         </SafeAreaView>
//       </Modal>
//     </SafeAreaView>
//   );
// };

// const Detail = ({ label, value }) => (
//   <View style={styles.detailRow}>
//     <Text style={styles.detailLabel}>{label}</Text>
//     <Text style={styles.detailValue}>{value || "—"}</Text>
//   </View>
// );

// const styles = StyleSheet.create({
//   safeArea: { flex: 1, backgroundColor: "#F8FAFC" },
//   modalSafe: { flex: 1, backgroundColor: "#F8FAFC" },
//   header: { minHeight: 68, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", backgroundColor: "#FFFFFF", borderBottomWidth: 1, borderBottomColor: "#E2E8F0" },
//   headerIcon: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
//   headerTitleWrap: { flex: 1, paddingHorizontal: 6 },
//   headerTitle: { fontSize: 19, fontWeight: "800", color: "#0F172A" },
//   headerSubtitle: { fontSize: 12, color: "#64748B", marginTop: 2 },
//   content: { padding: 18, paddingBottom: 36 },
//   introCard: { borderRadius: 16, padding: 16, backgroundColor: "#EEF2FF", flexDirection: "row", alignItems: "flex-start", marginBottom: 14 },
//   introIcon: { width: 42, height: 42, borderRadius: 13, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", marginRight: 12 },
//   introCopy: { flex: 1 },
//   introTitle: { color: "#1E1B4B", fontSize: 15, fontWeight: "800", marginBottom: 5 },
//   introText: { color: "#4338CA", fontSize: 12, lineHeight: 18 },
//   launchButton: { backgroundColor: "#4F46E5", borderRadius: 13, minHeight: 50, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9, marginBottom: 22 },
//   launchButtonText: { color: "#FFFFFF", fontWeight: "800", fontSize: 15 },
//   sectionHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
//   sectionTitle: { color: "#0F172A", fontSize: 19, fontWeight: "800" },
//   sectionSubtitle: { color: "#64748B", fontSize: 12, marginTop: 3 },
//   smallRefresh: { flexDirection: "row", alignItems: "center", gap: 4, padding: 6 },
//   smallRefreshText: { fontWeight: "700", fontSize: 12 },
//   complaintCard: { backgroundColor: "#FFFFFF", borderRadius: 15, borderWidth: 1, borderColor: "#E2E8F0", padding: 15, marginBottom: 11 },
//   cardTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
//   cardIcon: { width: 36, height: 36, borderRadius: 11, backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
//   cardTitle: { color: "#0F172A", fontSize: 15, fontWeight: "800" },
//   cardReason: { color: "#475569", fontSize: 13, marginTop: 5 },
//   cardMeta: { color: "#64748B", fontSize: 11, marginTop: 7 },
//   detailsLink: { color: "#4F46E5", fontSize: 12, fontWeight: "700", marginTop: 12 },
//   statusPill: { borderRadius: 30, paddingHorizontal: 10, paddingVertical: 5 },
//   statusText: { fontSize: 11, fontWeight: "800" },
//   centerState: { alignItems: "center", justifyContent: "center", padding: 40 },
//   stateText: { color: "#64748B", marginTop: 10, fontSize: 13 },
//   emptyCard: { alignItems: "center", backgroundColor: "#FFFFFF", borderRadius: 16, padding: 28, borderWidth: 1, borderColor: "#E2E8F0" },
//   emptyTitle: { fontSize: 16, color: "#0F172A", fontWeight: "800", marginTop: 11 },
//   emptyText: { color: "#64748B", fontSize: 13, textAlign: "center", lineHeight: 19, marginTop: 6 },
//   modalHeader: { height: 58, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: "#E2E8F0", backgroundColor: "#FFFFFF" },
//   modalTitle: { color: "#0F172A", fontSize: 17, fontWeight: "800" },
//   formContent: { padding: 18, paddingBottom: 40 },
//   formIntro: { color: "#64748B", lineHeight: 19, marginBottom: 16, fontSize: 13 },
//   label: { color: "#1E293B", fontWeight: "700", fontSize: 13, marginTop: 13, marginBottom: 7 },
//   pickerBox: { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 11, overflow: "hidden" },
//   input: { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 11, paddingHorizontal: 12, paddingVertical: 11, color: "#0F172A", fontSize: 14 },
//   multilineInput: { minHeight: 140, paddingTop: 12 },
//   helperText: { color: "#64748B", fontSize: 11, marginTop: 5 },
//   submitButton: { backgroundColor: "#4F46E5", minHeight: 50, borderRadius: 12, marginTop: 23, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9 },
//   submitButtonText: { color: "#FFFFFF", fontWeight: "800", fontSize: 14 },
//   disabledButton: { opacity: 0.55 },
//   detailContent: { padding: 18, paddingBottom: 40 },
//   detailStatusRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 15 },
//   detailHeading: { fontSize: 18, fontWeight: "800", color: "#0F172A" },
//   detailRow: { borderBottomWidth: 1, borderBottomColor: "#E2E8F0", paddingVertical: 11 },
//   detailLabel: { color: "#64748B", fontSize: 11, fontWeight: "700", textTransform: "uppercase", marginBottom: 4 },
//   detailValue: { color: "#0F172A", fontSize: 14, lineHeight: 20 },
//   responseCard: { borderRadius: 14, backgroundColor: "#EEF2FF", padding: 15, marginTop: 18 },
//   responseTitle: { color: "#312E81", fontWeight: "800", fontSize: 14 },
//   responseText: { color: "#3730A3", fontSize: 13, lineHeight: 19, marginTop: 9 },
//   responseMeta: { color: "#6366F1", fontSize: 11, marginTop: 9 },
//   historyTitle: { color: "#0F172A", fontSize: 16, fontWeight: "800", marginTop: 23, marginBottom: 10 },
//   historyRow: { flexDirection: "row", paddingVertical: 9 },
//   timelineDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: "#4F46E5", marginTop: 4, marginRight: 11 },
//   historyContent: { flex: 1 },
//   historyStatus: { color: "#0F172A", fontSize: 13, fontWeight: "800" },
//   historyMeta: { color: "#64748B", fontSize: 11, marginTop: 3 },
//   historyResponse: { color: "#475569", fontSize: 12, marginTop: 6, lineHeight: 17 },
// });

// export default ComplaintUserScreen;
