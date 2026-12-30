import React, {useCallback, useEffect, useState} from "react";
import {ActivityIndicator, Alert, SafeAreaView, ScrollView, StyleSheet, Text, TouchableOpacity, View} from "react-native";
import {compareSelectionStore, useCompareSelection} from "../../services/compareSelectionStore";
import {fetchTutorComparison} from "../../services/compareTutorsApi";

const fields = [
  ["Qualification", ["qualification"]],
  ["Experience", ["experience"]],
  ["Teaching mode", ["teachingMode", "teaching_mode"]],
  ["Institute", ["institute"]],
  ["Grade", ["grade"]],
  ["Hourly fee", ["hourlyRate", "hourly_rate", "rate"]],
  ["Rating", ["averageRating", "average_rating", "rating"]],
  ["Reviews", ["totalReviews", "total_reviews"]],
  ["Location", ["location"]],
];
const valueFor = (obj, keys) => {
  const value = keys.map((key) => obj?.[key]).find((item) => item !== undefined && item !== null && item !== "");
  return value === undefined ? "—" : String(value);
};
const unwrap = (data) => Array.isArray(data) ? data : data?.tutors || data?.data || data?.results || [];

export default function CompareTutorsScreen({navigation}) {
  const selection = useCompareSelection();
  const [tutors, setTutors] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const ids = selection.tutorIds;

  const load = useCallback(async () => {
    if (!selection.courseId || ids.length < 2) { setTutors([]); return; }
    setLoading(true); setError("");
    try {
      const result = await fetchTutorComparison(selection.courseId, ids);
      const records = unwrap(result);
      // API may return its own ordering; restore the user's pick order.
      const byId = new Map(records.map((t) => [Number(t.tutorId ?? t.tutor_id ?? t.id), t]));
      const merged = ids.map((id) => byId.get(Number(id))).filter(Boolean);
      setTutors(merged.length ? merged : records);
    } catch (e) { setError(e.message || "Unable to load tutor comparison."); }
    finally { setLoading(false); }
  }, [selection.courseId, ids.join(",")]);

  useEffect(() => { load(); }, [load]);

  const remove = (tutor) => {
    const id = Number(tutor.tutorId ?? tutor.tutor_id ?? tutor.id);
    compareSelectionStore.remove(id);
    if (ids.length <= 2) Alert.alert("Select another tutor", "At least two tutors are needed to compare.");
  };

  return <SafeAreaView style={styles.screen}>
    <View style={styles.header}>
      <TouchableOpacity onPress={() => navigation.goBack()}><Text style={styles.back}>‹  Back</Text></TouchableOpacity>
      <Text style={styles.title}>Compare tutors</Text>
      <Text style={styles.subtitle}>{ids.length} of 3 selected · choose at least 2</Text>
    </View>
    {loading ? <ActivityIndicator style={styles.center} size="large" color="#168779" /> : null}
    {!!error && <View style={styles.errorBox}><Text style={styles.error}>{error}</Text><TouchableOpacity onPress={load}><Text style={styles.retry}>Retry</Text></TouchableOpacity></View>}
    {!loading && ids.length < 2 && <Text style={styles.empty}>Go back and select at least two tutors from the same course.</Text>}
    {!loading && tutors.length > 0 && <ScrollView horizontal contentContainerStyle={styles.table}>
      <View style={styles.labelColumn}><View style={styles.labelHead}><Text style={styles.labelHeadText}>Details</Text></View>{fields.map(([label]) => <View key={label} style={styles.labelCell}><Text style={styles.label}>{label}</Text></View>)}</View>
      {tutors.map((tutor, i) => <View key={tutor.tutorId ?? tutor.tutor_id ?? tutor.id ?? i} style={styles.tutorColumn}>
        <View style={styles.tutorHead}><Text numberOfLines={2} style={styles.name}>{valueFor(tutor,["tutorName","tutor_name","fullName","name"])}</Text><TouchableOpacity onPress={() => navigation.navigate("TutorReviews", {tutorId: Number(tutor.tutorId ?? tutor.tutor_id ?? tutor.id)})}><Text style={styles.reviews}>Read reviews</Text></TouchableOpacity><TouchableOpacity onPress={() => remove(tutor)}><Text style={styles.remove}>Remove</Text></TouchableOpacity></View>
        {fields.map(([label, keys]) => <View key={label} style={styles.cell}><Text style={styles.value}>{valueFor(tutor,keys)}</Text></View>)}
      </View>)}
    </ScrollView>}
    {ids.length < 3 && <Text style={styles.hint}>Return to tutor search to add another tutor (maximum 3).</Text>}
  </SafeAreaView>;
}

const styles = StyleSheet.create({screen:{flex:1,backgroundColor:"#F5F8F8"},header:{padding:20,backgroundColor:"white",borderBottomWidth:1,borderBottomColor:"#E5ECEB"},back:{color:"#168779",fontSize:16,fontWeight:"700",marginBottom:14},title:{fontSize:25,fontWeight:"800",color:"#173A36"},subtitle:{color:"#70817F",marginTop:5},center:{marginTop:40},table:{padding:14,alignItems:"stretch"},labelColumn:{width:112},tutorColumn:{width:205,marginLeft:8,backgroundColor:"white",borderRadius:12,overflow:"hidden",elevation:2},labelHead:{height:80,justifyContent:"center"},labelHeadText:{fontWeight:"800",color:"#52615F"},labelCell:{height:58,justifyContent:"center",borderBottomWidth:1,borderColor:"#E8EEEE",paddingRight:5},label:{fontWeight:"700",color:"#52615F",fontSize:12},tutorHead:{height:80,padding:12,justifyContent:"center",borderBottomWidth:1,borderColor:"#E8EEEE"},name:{fontWeight:"800",fontSize:15,color:"#173A36"},reviews:{color:"#168779",fontSize:12,marginTop:4,fontWeight:"700"},remove:{color:"#C04444",fontSize:12,marginTop:6,fontWeight:"700"},cell:{height:58,justifyContent:"center",paddingHorizontal:12,borderBottomWidth:1,borderColor:"#E8EEEE"},value:{color:"#243A37",fontSize:13},empty:{margin:24,color:"#52615F",textAlign:"center"},errorBox:{margin:16,padding:14,backgroundColor:"#FFF0F0",borderRadius:10},error:{color:"#A52F2F"},retry:{color:"#168779",fontWeight:"700",marginTop:8},hint:{padding:16,color:"#70817F",textAlign:"center"}});
