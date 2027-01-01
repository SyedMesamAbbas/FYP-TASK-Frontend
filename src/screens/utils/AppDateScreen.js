// Change App Date: the screen, and the strip shown while the date is changed.
import React, { useEffect, useState } from "react";
import { Alert, AppState, Platform, StyleSheet, Text, TouchableOpacity } from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { initialWindowMetrics } from "react-native-safe-area-context";
import { Button, Card, Empty, Screen, Sub, Title } from "../Attendance/ui";
import { niceDate, niceTime, toDate, toTime } from "../Attendance/api";
import { appNow, clearAppNow, loadAppClock, setAppNow, useAppClock } from "../../services/appClock";
import { loadLimits } from "../../services/limits";
import colors from "./colors";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const STACKS = ["StudentStack", "TutorStack", "ParentStack"];

// Draws again every second, so the shown time keeps running.
const useNow = () => {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick(n => n + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  return appNow();
};

// Separate from the screen: Android opens the picker again whenever its parent is drawn again.
const NowCard = ({ changed }) => {
  const now = useNow();
  return (
    <Card>
      <Title>{DAYS[now.getDay()]}, {niceDate(toDate(now))}</Title>
      <Sub>{niceTime(toTime(now))}</Sub>
      <Sub>{changed ? "This is a date you chose." : "This is the real date."}</Sub>
    </Card>
  );
};

const AppDateScreen = ({ navigation }) => {
  const { chosen, allowed } = useAppClock();
  const [step, setStep] = useState(null); // null, then "date", then "time"
  const [draft, setDraft] = useState(null);

  useEffect(() => {
    loadLimits();
  }, []);

  const run = async action => {
    try {
      await action();
    } catch (e) {
      Alert.alert("Not saved", "The date could not be saved on this phone. Please try again.");
    }
  };
  const open = () => {
    setDraft(appNow());
    setStep("date");
  };
  const next = date => {
    setDraft(date);
    if (step === "date") {
      setStep("time");
      return;
    }
    setStep(null);
    run(() => setAppNow(date));
  };
  const pick = (event, picked) => {
    if (!picked || event?.type === "dismissed") return;
    const date = new Date(draft);
    if (step === "date") date.setFullYear(picked.getFullYear(), picked.getMonth(), picked.getDate());
    else date.setHours(picked.getHours(), picked.getMinutes(), 0, 0);
    // The iPhone picker stays open while it is turned, so there the button moves on.
    if (Platform.OS === "ios") setDraft(date);
    else next(date);
  };

  return (
    <Screen navigation={navigation} title="Change App Date">
      <NowCard changed={!!chosen} />
      {allowed ? (
        <>
          <Button title="Change date and time" onPress={open} disabled={!!step} />
          {step ? (
            <DateTimePicker key={step} mode={step} value={draft} onValueChange={pick} onDismiss={() => setStep(null)} />
          ) : null}
          {step && Platform.OS === "ios" ? (
            <>
              <Button title={step === "date" ? "Next: time" : "Done"} onPress={() => next(draft)} />
              <Button title="Cancel" outline onPress={() => setStep(null)} />
            </>
          ) : null}
        </>
      ) : <Empty>The admin has not turned on changing the date.</Empty>}
      {chosen ? <Button title="Back to real date" outline onPress={() => run(clearAppNow)} /> : null}
      <Card>
        <Title>What changes</Title>
        <Sub>Only this phone changes: today's classes, upcoming and past classes, and the dates you can choose.</Sub>
        <Sub>The server keeps the real date. Attendance, deadlines, class reminders, payments and messages do not change.</Sub>
      </Card>
    </Screen>
  );
};

export default AppDateScreen;

const Strip = ({ onPress }) => {
  const now = useNow();
  return (
    <TouchableOpacity style={styles.strip} onPress={onPress} accessibilityRole="button">
      <Text style={styles.text}>
        App date: {DAYS[now.getDay()].slice(0, 3)}, {niceDate(toDate(now))}, {niceTime(toTime(now))} · Change
      </Text>
    </TouchableOpacity>
  );
};

/** Loads the saved date, and keeps the strip under the student, tutor and parent screens. */
export const AppDateStrip = ({ navigationRef }) => {
  const { chosen } = useAppClock();
  const [inApp, setInApp] = useState(false);

  useEffect(() => {
    loadAppClock();
    const check = () => {
      const state = navigationRef?.isReady?.() ? navigationRef.getRootState() : null;
      setInApp(STACKS.includes(state?.routes?.[state.index]?.name));
    };
    check();
    return navigationRef?.addListener?.("state", check);
  }, [navigationRef]);

  // The Admin's switch is read after login and each time the app is opened again.
  useEffect(() => {
    if (!inApp) return undefined;
    loadLimits();
    const subscription = AppState.addEventListener("change", state => {
      if (state === "active") loadLimits();
    });
    return () => subscription.remove();
  }, [inApp]);

  if (!chosen || !inApp) return null;
  return <Strip onPress={() => navigationRef.navigate("AppDate")} />;
};

const styles = StyleSheet.create({
  strip: {
    backgroundColor: "#B45309", paddingHorizontal: 12, paddingTop: 8,
    paddingBottom: 8 + (initialWindowMetrics?.insets?.bottom || 0),
  },
  text: { color: colors.white, fontSize: 13, fontWeight: "700", textAlign: "center" },
});
