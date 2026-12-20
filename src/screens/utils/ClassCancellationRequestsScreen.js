import React, {useCallback, useMemo, useState} from "react";
import {ActivityIndicator, Alert, FlatList, Modal, RefreshControl, SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, TextInput, TouchableOpacity, View} from "react-native";
import {useFocusEffect} from "@react-navigation/native";
import {classCancellationApi} from "../../services/classCancellationApi";

const TEAL = "#168779";
const FILTERS = ["All", "Pending", "Approved", "Rejected"];
const statusColor = (status) => ({approved: "#16834A", rejected: "#C0392B", pending: "#C47A08"}[String(status || "Pending").toLowerCase()] || "#687574");
const cleanDate = (value) => value ? String(value).slice(0, 10) : "Date not set";
const displayTime = (value) => value ? String(value) : "Time not set";
const prettyRequested = (value) => value ? String(value).replace("T", " ").slice(0, 16) : "—";

export default function ClassCancellationRequestsScreen({navigation, route, role: roleProp}) {
  const role = (roleProp || route?.params?.role) === "Tutor" ? "Tutor" : "Student";
  const [items, setItems] = useState([]);
  const [filter, setFilter] = useState("All");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [decision, setDecision] = useState(null);
  const [responseText, setResponseText] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true); else setLoading(true);
    setError("");
    try {
      const result = await classCancellationApi.list(role);
      if (!Array.isArray(result)) throw new Error("Unexpected response from cancellation requests API.");
      setItems(result);
    } catch (e) { setError(e?.message || "Unable to load cancellation requests."); }
    finally { setLoading(false); setRefreshing(false); }
  }, [role]);

  useFocusEffect(useCallback(() => { load(true); }, [load]));

  const visible = useMemo(() => items.filter((item) => filter === "All" || String(item.status || "Pending").toLowerCase() === filter.toLowerCase()), [items, filter]);

  const submitDecision = async (approve) => {
    if (!decision || saving) return;
    const id = decision.cancellationId ?? decision.cancellation_id;
    setSaving(true);
    try {
      const result = await classCancellationApi.decide(id, approve ? "Approved" : "Rejected", responseText);
      setDecision(null); setResponseText("");
      Alert.alert(approve ? "Cancellation approved" : "Cancellation rejected", result?.message || (approve ? "The class has been cancelled." : "The class remains scheduled."));
      await load(true);
    } catch (e) { Alert.alert("Unable to save decision", e?.message || "Please try again."); }
    finally { setSaving(false); }
  };

  const renderItem = ({item}) => {
    const status = item.status || "Pending";
    const pending = String(status).toLowerCase() === "pending";
    // The current ASP.NET API authorizes the decision endpoint to tutors only.
    // Student requests remain read-only until the tutor decides.
    const canDecide = role === "Tutor" && pending;
    const nameLabel = role === "Tutor" ? "Student" : "Tutor";
    const otherName = role === "Tutor" ? item.studentName : item.tutorName;
    const fee = Number(item.cancellationFee || 0);
    const currency = item.currency || "PKR";
    return <View style={styles.card}>
      <View style={styles.cardTitleRow}>
        <Text style={styles.course} numberOfLines={2}>{item.courseName || "Class"}</Text>
        <View style={[styles.badge, {backgroundColor: `${statusColor(status)}18`}]}><Text style={[styles.badgeText, {color: statusColor(status)}]}>{status}</Text></View>
      </View>
      <View style={styles.details}>
        <Detail label={nameLabel} value={otherName || "—"}/>
        <Detail label="Class" value={`${cleanDate(item.classDate)}  ·  ${displayTime(item.time)}`}/>
        <Detail label="Day" value={item.day || "—"}/>
        <Detail label="Reason" value={item.reason || "—"}/>
        <Detail label="Late cancellation" value={item.isLate ? "Yes" : "No"}/>
        <Detail label="Fee" value={`${currency} ${fee.toFixed(2)}`}/>
        <Detail label="Requested" value={prettyRequested(item.requestedAt)}/>
        {!!item.tutorResponse && <Detail label="Response" value={item.tutorResponse}/>}
        {String(status).toLowerCase() === "approved" && !!item.classStatus && <Detail label="Class status" value={item.classStatus}/>}
      </View>
      {canDecide ? <>
        <Text style={styles.explanation}>The student requested this cancellation. Approving cancels the class; rejecting keeps it scheduled.</Text>
        <View style={styles.actionRow}>
          <TouchableOpacity style={styles.rejectButton} onPress={() => {setResponseText(""); setDecision({...item, _approve: false});}}><Text style={styles.rejectText}>Reject</Text></TouchableOpacity>
          <TouchableOpacity style={styles.approveButton} onPress={() => {setResponseText(""); setDecision({...item, _approve: true});}}><Text style={styles.approveText}>Approve</Text></TouchableOpacity>
        </View>
      </> : pending ? <Text style={styles.waiting}>Waiting for the tutor to decide. The class remains scheduled until then.</Text> : null}
    </View>;
  };

  return <SafeAreaView style={styles.screen}>
    <StatusBar barStyle="dark-content" backgroundColor="#F6F9F8"/>
    <View style={styles.header}>
      <TouchableOpacity onPress={() => navigation.goBack()} style={styles.back} accessibilityRole="button"><Text style={styles.backText}>‹</Text></TouchableOpacity>
      <View style={styles.headerText}><Text style={styles.title}>{role === "Tutor" ? "Cancellation Requests" : "My Cancellation Requests"}</Text><Text style={styles.subtitle}>{role === "Tutor" ? "Review requests from your students" : "Track your class cancellation requests"}</Text></View>
      <TouchableOpacity onPress={() => load(true)} style={styles.refresh} accessibilityRole="button"><Text style={styles.refreshText}>↻</Text></TouchableOpacity>
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
      {FILTERS.map((value) => <TouchableOpacity key={value} onPress={() => setFilter(value)} style={[styles.filter, filter === value && styles.activeFilter]}><Text style={[styles.filterText, filter === value && styles.activeFilterText]}>{value}</Text></TouchableOpacity>)}
    </ScrollView>
    {loading ? <View style={styles.center}><ActivityIndicator size="large" color={TEAL}/><Text style={styles.muted}>Loading cancellation requests…</Text></View>
      : error ? <View style={styles.center}><Text style={styles.errorTitle}>Could not load requests</Text><Text style={styles.errorText}>{error}</Text><TouchableOpacity style={styles.retry} onPress={() => load()}><Text style={styles.retryText}>Retry</Text></TouchableOpacity></View>
      : <FlatList data={visible} keyExtractor={(item, index) => String(item.cancellationId ?? item.cancellation_id ?? index)} renderItem={renderItem} contentContainerStyle={visible.length ? styles.list : styles.emptyList} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={TEAL}/>} ListEmptyComponent={<View style={styles.center}><Text style={styles.emptyTitle}>{filter === "All" ? "No cancellation requests yet" : `No ${filter.toLowerCase()} requests`}</Text><Text style={styles.muted}>{filter === "All" ? "New requests will appear here." : "Try another status filter."}</Text></View>}/>}
    <Modal visible={!!decision} transparent animationType="fade" onRequestClose={() => !saving && setDecision(null)}>
      <View style={styles.modalBackdrop}><View style={styles.modal}>
        <Text style={styles.modalTitle}>{decision?._approve ? "Approve cancellation?" : "Reject cancellation?"}</Text>
        <Text style={styles.modalBody}>{decision?._approve ? "The class will be marked Cancelled." : "The class will remain scheduled."}</Text>
        <TextInput value={responseText} onChangeText={setResponseText} maxLength={1000} multiline numberOfLines={3} placeholder="Response to student (optional)" placeholderTextColor="#8A9997" style={styles.input}/>
        <View style={styles.modalActions}><TouchableOpacity disabled={saving} onPress={() => setDecision(null)} style={styles.cancelModal}><Text style={styles.cancelText}>Back</Text></TouchableOpacity><TouchableOpacity disabled={saving} onPress={() => submitDecision(!!decision?._approve)} style={styles.confirm}><Text style={styles.confirmText}>{saving ? "Saving…" : decision?._approve ? "Approve" : "Reject"}</Text></TouchableOpacity></View>
      </View></View>
    </Modal>
  </SafeAreaView>;
}

function Detail({label, value}) { return <View style={styles.detail}><Text style={styles.detailLabel}>{label}</Text><Text style={styles.detailValue}>{value}</Text></View>; }

const styles = StyleSheet.create({screen:{flex:1,backgroundColor:"#F6F9F8"},header:{flexDirection:"row",alignItems:"center",paddingHorizontal:16,paddingVertical:12,backgroundColor:"white",borderBottomColor:"#E7EFED",borderBottomWidth:1},back:{width:38,height:42,alignItems:"flex-start",justifyContent:"center"},backText:{fontSize:36,lineHeight:40,color:TEAL},headerText:{flex:1},title:{fontSize:20,fontWeight:"800",color:"#1C3835"},subtitle:{fontSize:12,color:"#73827F",marginTop:3},refresh:{width:38,height:40,alignItems:"center",justifyContent:"center"},refreshText:{fontSize:28,color:TEAL},filters:{paddingHorizontal:14,paddingVertical:12,gap:8},filter:{paddingHorizontal:15,paddingVertical:8,borderRadius:20,backgroundColor:"white",borderColor:"#E3EBE9",borderWidth:1},activeFilter:{backgroundColor:"#DDF2EE",borderColor:"#A9D8CF"},filterText:{fontSize:13,color:"#647370",fontWeight:"600"},activeFilterText:{color:TEAL,fontWeight:"800"},list:{paddingHorizontal:14,paddingBottom:24},emptyList:{flexGrow:1,padding:20},card:{backgroundColor:"white",borderRadius:16,padding:16,marginBottom:12,borderColor:"#E9EFED",borderWidth:1,elevation:1},cardTitleRow:{flexDirection:"row",alignItems:"flex-start",gap:8},course:{flex:1,fontWeight:"800",fontSize:17,color:"#213C38"},badge:{paddingHorizontal:10,paddingVertical:5,borderRadius:20},badgeText:{fontSize:12,fontWeight:"800"},details:{marginTop:8},detail:{flexDirection:"row",alignItems:"flex-start",paddingTop:8},detailLabel:{width:112,fontSize:12,color:"#7A8885",fontWeight:"600"},detailValue:{flex:1,color:"#30433F",fontSize:13,lineHeight:19},explanation:{color:"#74817E",fontSize:12,lineHeight:18,marginTop:14},actionRow:{flexDirection:"row",gap:10,marginTop:10},rejectButton:{flex:1,borderColor:"#D66A63",borderWidth:1,borderRadius:10,paddingVertical:11,alignItems:"center"},rejectText:{color:"#B13E38",fontWeight:"800"},approveButton:{flex:1,backgroundColor:TEAL,borderRadius:10,paddingVertical:12,alignItems:"center"},approveText:{color:"white",fontWeight:"800"},waiting:{paddingTop:12,color:"#72817E",fontSize:12,fontStyle:"italic",lineHeight:18},center:{flex:1,justifyContent:"center",alignItems:"center",padding:28},muted:{color:"#7A8885",marginTop:7,textAlign:"center"},errorTitle:{color:"#263E3A",fontSize:17,fontWeight:"800"},errorText:{color:"#7A8885",marginTop:8,textAlign:"center"},retry:{backgroundColor:TEAL,paddingHorizontal:22,paddingVertical:11,borderRadius:9,marginTop:16},retryText:{color:"white",fontWeight:"800"},emptyTitle:{fontSize:17,fontWeight:"800",color:"#344541"},modalBackdrop:{flex:1,backgroundColor:"rgba(12,28,25,0.48)",justifyContent:"center",padding:22},modal:{backgroundColor:"white",borderRadius:18,padding:20},modalTitle:{fontSize:19,fontWeight:"800",color:"#243B37"},modalBody:{color:"#71807D",marginTop:8,lineHeight:20},input:{minHeight:88,maxHeight:140,borderWidth:1,borderColor:"#DCE6E3",borderRadius:10,padding:12,textAlignVertical:"top",marginTop:16,color:"#233B37"},modalActions:{flexDirection:"row",justifyContent:"flex-end",gap:10,marginTop:16},cancelModal:{paddingHorizontal:16,paddingVertical:11},cancelText:{color:"#667572",fontWeight:"700"},confirm:{backgroundColor:TEAL,paddingHorizontal:18,paddingVertical:11,borderRadius:9},confirmText:{color:"white",fontWeight:"800"}});
