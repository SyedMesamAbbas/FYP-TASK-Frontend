import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Picker } from "@react-native-picker/picker";
import Icon from "react-native-vector-icons/MaterialIcons";
import { useFocusEffect } from "@react-navigation/native";
import { complaintsApi } from "../../services/complaintsApi";
import colors from "../utils/colors";
import { classWhen, localDateTime, partyName } from "../utils/complaintFormat";

const FILTERS = ["All", "Pending", "UnderReview", "Resolved", "Rejected"];
const PALETTE = {
  Pending: ["#FEF3C7", "#92400E"],
  UnderReview: ["#DBEAFE", "#1D4ED8"],
  Resolved: ["#DCFCE7", "#166534"],
  Rejected: ["#FEE2E2", "#B91C1C"],
};
const titleStatus = status => status === "UnderReview" ? "Under Review" : status;
const formatDate = localDateTime;

const AdminComplaintManagement = ({ navigation }) => {
  const [filter, setFilter] = useState("All");
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [detailVisible, setDetailVisible] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selected, setSelected] = useState(null);
  const [history, setHistory] = useState([]);
  const [status, setStatus] = useState("UnderReview");
  const [response, setResponse] = useState("");
  const [upheld, setUpheld] = useState(false);
  const [serious, setSerious] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (spinner = true) => {
    try {
      if (spinner) setLoading(true);
      const result = await complaintsApi.adminComplaints(filter === "All" ? undefined : filter);
      setComplaints(Array.isArray(result.data) ? result.data : []);
    } catch (error) {
      Alert.alert("Unable to load complaints", error?.message || "Please try again.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [filter]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const openComplaint = async item => {
    setDetailVisible(true);
    setDetailLoading(true);
    setSelected(null);
    setHistory([]);
    try {
      const result = await complaintsApi.adminComplaint(item.complaint_id);
      setSelected(result.complaint);
      setHistory(Array.isArray(result.history) ? result.history : []);
      setStatus(result.complaint?.status || "Pending");
      setResponse(result.complaint?.admin_response || "");
      setUpheld(!!result.flags?.is_upheld);
      setSerious(!!result.flags?.is_serious);
    } catch (error) {
      setDetailVisible(false);
      Alert.alert("Unable to open complaint", error?.message || "Please try again.");
    } finally {
      setDetailLoading(false);
    }
  };

  const saveReview = () => {
    if (!selected) return;
    if (response.trim().length < 2) {
      Alert.alert("Add a response", "An Admin response is required before saving the review.");
      return;
    }
    Alert.alert("Save complaint review?", `Update case #${selected.complaint_id} to ${titleStatus(status)}?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Save review",
        onPress: async () => {
          if (saving) return;
          setSaving(true);
          try {
            await complaintsApi.review(selected.complaint_id, {
              status, admin_response: response.trim(), is_upheld: status === "Resolved" && upheld, is_serious: serious,
            });
            setDetailVisible(false);
                  await load(false);
            Alert.alert("Review saved", "The complaint history has been updated. No automatic account penalty was applied.");
          } catch (error) {
            Alert.alert("Could not save review", error?.message || "Please try again.");
          } finally {
            setSaving(false);
          }
        },
      },
    ]);
  };

  const statusBadge = value => {
    const [backgroundColor, color] = PALETTE[value] || PALETTE.Pending;
    return <View style={[styles.statusBadge, { backgroundColor }]}><Text style={[styles.statusBadgeText, { color }]}>{titleStatus(value)}</Text></View>;
  };

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerIcon} onPress={() => navigation.goBack()}><Icon name="arrow-back" size={23} color="#0F172A" /></TouchableOpacity>
        <View style={{ flex: 1 }}><Text style={styles.headerTitle}>Complaint Management</Text><Text style={styles.headerSubtitle}>Admin review queue and audit history</Text></View>
        <TouchableOpacity style={styles.headerIcon} onPress={() => { setRefreshing(true); load(false); }}><Icon name="refresh" size={22} color="#0F172A" /></TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(false); }} tintColor={colors.primary || "#1E8E7E"} />}
      >
        <View style={styles.notice}>
          <Icon name="admin-panel-settings" size={24} color="#4338CA" />
          <Text style={styles.noticeText}>Review case details and class context, then record a response and status. Complaints do not automatically block, suspend, or penalize either party.</Text>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll} contentContainerStyle={styles.filters}>
          {FILTERS.map(item => (
            <TouchableOpacity key={item} onPress={() => setFilter(item)} style={[styles.filterChip, filter === item && styles.filterChipActive]}>
              <Text style={[styles.filterText, filter === item && styles.filterTextActive]}>{titleStatus(item)}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <View style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}>
          {[["Total", null, "#1D4ED8"], ["Pending", "Pending", "#92400E"], ["Review", "UnderReview", "#1D4ED8"], ["Resolved", "Resolved", "#166534"]].map(([label, value, tint]) => (
            <View key={label} style={{ flex: 1, alignItems: "center", backgroundColor: "#FFFFFF", borderRadius: 12, paddingVertical: 10, borderWidth: 1, borderColor: "#E2E8F0" }}>
              <Text style={{ fontSize: 18, fontWeight: "800", color: tint }}>{value ? complaints.filter(c => c.status === value).length : complaints.length}</Text>
              <Text style={{ fontSize: 11, color: "#64748B" }}>{label}</Text>
            </View>
          ))}
        </View>

        <View style={styles.queueHeader}><Text style={styles.queueTitle}>{filter === "All" ? "All complaints" : titleStatus(filter)}</Text><Text style={styles.queueCount}>{complaints.length} cases</Text></View>

        {loading ? (
          <View style={styles.center}><ActivityIndicator size="large" color={colors.primary || "#1E8E7E"} /><Text style={styles.muted}>Loading review queue…</Text></View>
        ) : complaints.length ? complaints.map(item => (
          <TouchableOpacity key={item.complaint_id} style={styles.caseCard} onPress={() => openComplaint(item)} activeOpacity={0.84}>
            <View style={styles.caseTop}><Text style={styles.caseId}>Case #{item.complaint_id}</Text>{statusBadge(item.status)}</View>
            <Text style={styles.caseParties}>{partyName(item, "complainant")} <Text style={styles.arrow}>→</Text> {item.accused_user_id === null ? "Not named" : partyName(item, "accused")}</Text>
            <Text style={styles.caseRoles}>{item.complainant_role} complaint about {item.accused_role}</Text>
            <Text style={styles.caseReason}>{item.complaint_reason === "Other" ? item.other_reason : item.complaint_reason}</Text>
            <Text style={styles.caseMeta}>Student: {item.student_name || "Not recorded"}</Text>
            {item.withdrawn_at ? <Text style={[styles.caseMeta, { color: "#B91C1C", fontWeight: "700" }]}>Withdrawn by user</Text> : null}
            <Text style={styles.caseMeta}>Class: {classWhen(item)}{item.request_status ? ` · ${item.request_status}` : ""}</Text>
            <Text style={styles.caseMeta}>{item.course_name || "General Complaint"} · {formatDate(item.created_at)}</Text>
            <Text style={styles.openLink}>Inspect and review  ›</Text>
          </TouchableOpacity>
        )) : (
          <View style={styles.empty}><Icon name="task-alt" size={37} color="#94A3B8" /><Text style={styles.emptyTitle}>No cases in this queue</Text><Text style={styles.muted}>New complaints will appear here when submitted.</Text></View>
        )}
      </ScrollView>

      <Modal visible={detailVisible} animationType="slide" onRequestClose={() => setDetailVisible(false)}>
        <SafeAreaView style={styles.modalSafe}>
          <View style={styles.modalHeader}>
            <TouchableOpacity style={styles.headerIcon} onPress={() => setDetailVisible(false)}><Icon name="arrow-back" size={23} color="#0F172A" /></TouchableOpacity>
            <Text style={styles.modalTitle}>Inspect complaint</Text><View style={styles.headerIcon} />
          </View>
          {detailLoading ? <View style={styles.center}><ActivityIndicator size="large" color={colors.primary || "#1E8E7E"} /><Text style={styles.muted}>Loading case…</Text></View> : selected ? (
            <ScrollView contentContainerStyle={styles.detailContent} keyboardShouldPersistTaps="handled">
              <View style={styles.detailTop}><Text style={styles.detailCase}>Case #{selected.complaint_id}</Text>{statusBadge(selected.status)}</View>
              <View style={styles.partiesCard}>
                <Party title="Complainant" name={partyName(selected, "complainant")} role={selected.complainant_role} email={selected.complainant_email} emailLabel={selected.complainant_role === "Parent" ? "CNIC" : null} />
                <View style={styles.partyDivider}><Icon name="arrow-downward" size={18} color="#94A3B8" /></View>
                <Party title="Accused party" name={selected.accused_user_id === null ? "Not named" : partyName(selected, "accused")} role={selected.accused_role} email={selected.accused_email} phone={selected.accused_phone} />
              </View>
              {selected.withdrawn_at ? <Detail label="Withdrawn by user" value={formatDate(selected.withdrawn_at)} /> : null}
              <Detail label="Student" value={selected.student_name || "Not recorded"} />
              <Detail label="Reason" value={selected.complaint_reason === "Other" ? selected.other_reason : selected.complaint_reason} />
              <Detail label="Description" value={selected.complaint_description} />
              <Detail label="Related course" value={selected.course_name || "Not specified"} />
              <Detail label="Related class" value={classWhen(selected)} />
              <Detail label="Class request" value={selected.related_request_id ? `#${selected.related_request_id} · ${selected.request_status || "Historical"}` : "No specific class selected"} />
              <Detail label="Submitted" value={formatDate(selected.created_at)} />
              <Detail label="Last updated" value={formatDate(selected.updated_at)} />

              <View style={styles.reviewPanel}>
                <Text style={styles.panelTitle}>Admin review</Text>
                <Text style={styles.label}>Status</Text>
                <View style={styles.pickerBox}><Picker selectedValue={status} onValueChange={setStatus}>{FILTERS.slice(1).map(value => <Picker.Item key={value} label={titleStatus(value)} value={value} />)}</Picker></View>
                <Text style={styles.label}>Admin response *</Text>
                <TextInput value={response} onChangeText={setResponse} style={styles.responseInput} multiline textAlignVertical="top" maxLength={4000} placeholder="Record your response and review outcome." />
                <Text style={styles.charCount}>{response.length}/4000</Text>
                {/* Only upheld complaints count towards restricting the tutor's course. */}
                {status === "Resolved" ? (
                  <View style={styles.flagRow}>
                    <Text style={styles.label}>Complaint upheld</Text>
                    <Switch value={upheld} onValueChange={setUpheld} accessibilityLabel="Complaint upheld" />
                  </View>
                ) : null}
                <View style={styles.flagRow}>
                  <Text style={styles.label}>Serious</Text>
                  <Switch value={serious} onValueChange={setSerious} accessibilityLabel="Serious complaint" />
                </View>
                <TouchableOpacity style={[styles.saveButton, saving && styles.disabled]} onPress={saveReview} disabled={saving}>
                  {saving ? <ActivityIndicator color="#FFFFFF" /> : <Icon name="save" size={19} color="#FFFFFF" />}
                  <Text style={styles.saveText}>{saving ? "Saving…" : "Save review and history"}</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.historyTitle}>Audit history</Text>
              {history.length ? history.map(entry => (
                <View key={entry.history_id} style={styles.historyRow}>
                  <View style={styles.historyDot} />
                  <View style={{ flex: 1 }}><Text style={styles.historyStatus}>{entry.previous_status ? `${titleStatus(entry.previous_status)} → ${titleStatus(entry.new_status)}` : `Submitted · ${titleStatus(entry.new_status)}`}</Text><Text style={styles.historyMeta}>{entry.changed_by_role} · {entry.changed_by_name || "Account"} · {formatDate(entry.created_at)}</Text>{entry.admin_response ? <Text style={styles.historyResponse}>{entry.admin_response}</Text> : null}</View>
                </View>
              )) : <Text style={styles.muted}>No audit entries.</Text>}
            </ScrollView>
          ) : null}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
};

const Party = ({ title, name, role, email, emailLabel, phone }) => (
  <View style={styles.party}>
    <Text style={styles.partyLabel}>{title}</Text>
    <Text style={styles.partyName}>{name || "Unknown user"}</Text>
    <Text style={styles.partyMeta}>{role || "User"}{email ? ` · ${email}` : ""}{phone ? ` · ${phone}` : ""}</Text>
  </View>
);
const Detail = ({ label, value }) => <View style={styles.detailRow}><Text style={styles.detailLabel}>{label}</Text><Text style={styles.detailValue}>{value || "—"}</Text></View>;

const styles = StyleSheet.create({
  flagRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  safe: { flex: 1, backgroundColor: "#F8FAFC" }, modalSafe: { flex: 1, backgroundColor: "#F8FAFC" },
  header: { minHeight: 67, paddingHorizontal: 11, flexDirection: "row", alignItems: "center", backgroundColor: "#FFFFFF", borderBottomWidth: 1, borderBottomColor: "#E2E8F0" },
  headerIcon: { width: 44, height: 44, alignItems: "center", justifyContent: "center" }, headerTitle: { fontSize: 17, fontWeight: "800", color: "#0F172A" }, headerSubtitle: { fontSize: 11, color: "#64748B", marginTop: 3 },
  content: { padding: 16, paddingBottom: 36 }, notice: { flexDirection: "row", alignItems: "center", gap: 11, backgroundColor: "#EEF2FF", borderRadius: 14, padding: 14, marginBottom: 16 }, noticeText: { flex: 1, color: "#3730A3", fontSize: 12, lineHeight: 18 },
  filterScroll: { flexGrow: 0, marginBottom: 16 }, filters: { gap: 8 }, filterChip: { borderRadius: 20, borderWidth: 1, borderColor: "#CBD5E1", backgroundColor: "#FFFFFF", paddingHorizontal: 13, paddingVertical: 9 }, filterChipActive: { backgroundColor: "#1E8E7E", borderColor: "#1E8E7E" }, filterText: { fontSize: 12, fontWeight: "700", color: "#475569" }, filterTextActive: { color: "#FFFFFF" },
  queueHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 11 }, queueTitle: { fontSize: 18, color: "#0F172A", fontWeight: "800" }, queueCount: { fontSize: 12, color: "#64748B" },
  caseCard: { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#E2E8F0", borderRadius: 15, padding: 14, marginBottom: 11 }, caseTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }, caseId: { color: "#64748B", fontWeight: "800", fontSize: 12 }, statusBadge: { borderRadius: 20, paddingHorizontal: 9, paddingVertical: 5 }, statusBadgeText: { fontWeight: "800", fontSize: 10 }, caseParties: { color: "#0F172A", fontWeight: "800", fontSize: 15 }, arrow: { color: "#94A3B8" }, caseRoles: { color: "#64748B", fontSize: 11, marginTop: 3 }, caseReason: { color: "#334155", fontSize: 13, marginTop: 9 }, caseMeta: { color: "#64748B", fontSize: 11, marginTop: 7 }, openLink: { color: "#0F766E", fontWeight: "800", fontSize: 12, marginTop: 11 },
  center: { padding: 40, alignItems: "center" }, muted: { color: "#64748B", fontSize: 12, marginTop: 8 }, empty: { backgroundColor: "#FFFFFF", borderRadius: 15, alignItems: "center", padding: 28 }, emptyTitle: { fontSize: 16, fontWeight: "800", color: "#0F172A", marginTop: 9 },
  modalHeader: { height: 58, backgroundColor: "#FFFFFF", borderBottomWidth: 1, borderBottomColor: "#E2E8F0", flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 8 }, modalTitle: { fontSize: 17, fontWeight: "800", color: "#0F172A" }, detailContent: { padding: 16, paddingBottom: 40 }, detailTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }, detailCase: { fontSize: 18, fontWeight: "800", color: "#0F172A" },
  partiesCard: { backgroundColor: "#FFFFFF", borderRadius: 14, borderWidth: 1, borderColor: "#E2E8F0", padding: 14, marginBottom: 10 }, party: { paddingVertical: 3 }, partyLabel: { color: "#64748B", fontSize: 10, fontWeight: "800", textTransform: "uppercase" }, partyName: { color: "#0F172A", fontSize: 15, fontWeight: "800", marginTop: 4 }, partyMeta: { color: "#64748B", fontSize: 11, marginTop: 3 }, partyDivider: { paddingVertical: 7, alignItems: "center" },
  detailRow: { borderBottomWidth: 1, borderBottomColor: "#E2E8F0", paddingVertical: 10 }, detailLabel: { color: "#64748B", fontSize: 10, fontWeight: "800", textTransform: "uppercase", marginBottom: 4 }, detailValue: { color: "#0F172A", fontSize: 13, lineHeight: 19 },
  reviewPanel: { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 15, padding: 14, marginTop: 17 }, panelTitle: { color: "#0F172A", fontWeight: "800", fontSize: 16, marginBottom: 4 }, label: { color: "#334155", fontSize: 12, fontWeight: "800", marginTop: 11, marginBottom: 6 }, pickerBox: { borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 10, overflow: "hidden" }, responseInput: { minHeight: 110, borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 10, backgroundColor: "#FFFFFF", padding: 11, color: "#0F172A" }, charCount: { textAlign: "right", color: "#64748B", fontSize: 10, marginTop: 5 }, saveButton: { minHeight: 48, backgroundColor: "#0F766E", borderRadius: 11, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 14 }, saveText: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" }, disabled: { opacity: 0.6 },
  historyTitle: { color: "#0F172A", fontWeight: "800", fontSize: 16, marginTop: 22, marginBottom: 8 }, historyRow: { flexDirection: "row", paddingVertical: 9 }, historyDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: "#0F766E", marginTop: 4, marginRight: 10 }, historyStatus: { color: "#0F172A", fontSize: 12, fontWeight: "800" }, historyMeta: { color: "#64748B", fontSize: 10, marginTop: 3 }, historyResponse: { color: "#475569", fontSize: 12, marginTop: 5, lineHeight: 17 },
});

export default AdminComplaintManagement;
