import React, { useState } from "react";
import { Alert, Text } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { api, useLoad } from "../Attendance/api";
import { Screen, Card, Title, Sub, Button, Input, styles } from "../Attendance/ui";
import colors from "../utils/colors";

// The secret stays on this phone, so only this phone can finish the reset.
const STORAGE_KEY = "passwordReset";

const RequestForm = ({ onSent }) => {
  const [email, setEmail] = useState("");
  const [cnic, setCnic] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);

  const send = async () => {
    setBusy(true);
    try {
      const result = await api("PasswordReset/request", "POST", { email, cnic, phone });
      await AsyncStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ secret: result.secret, callCode: result.callCode }),
      );
      Alert.alert("Request sent", result.message);
      onSent();
    } catch (e) {
      Alert.alert("Not sent", e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <Title>Ask for a password reset</Title>
      <Sub>Enter the same details that you used to register.</Sub>
      <Input label="Email" value={email} onChangeText={setEmail} autoCapitalize="none"
        autoCorrect={false} keyboardType="email-address" />
      <Input label="CNIC" value={cnic} onChangeText={setCnic} keyboardType="number-pad"
        maxLength={15} placeholder="13 digits" />
      <Input label="Registered mobile number" value={phone} onChangeText={setPhone}
        keyboardType="phone-pad" maxLength={16} placeholder="03001234567" />
      <Button title="Send request" busy={busy} onPress={send}
        disabled={!email.trim() || !cnic.trim() || !phone.trim()} />
    </Card>
  );
};

const NewPasswordForm = ({ secret, onDone }) => {
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (password !== again) return Alert.alert("Password", "The two passwords are not the same.");
    setBusy(true);
    try {
      const result = await api("PasswordReset/finish", "POST", { secret, newPassword: password });
      await AsyncStorage.removeItem(STORAGE_KEY);
      Alert.alert("Done", result.message);
      onDone();
    } catch (e) {
      Alert.alert("Not changed", e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <Title>Choose a new password</Title>
      <Sub>
        At least 8 characters, with a capital letter, a small letter, a number and a special
        character.
      </Sub>
      <Input label="New password" value={password} onChangeText={setPassword} secureTextEntry
        autoCapitalize="none" />
      <Input label="Repeat the new password" value={again} onChangeText={setAgain}
        secureTextEntry autoCapitalize="none" />
      <Button title="Save password" busy={busy} disabled={!password || !again} onPress={save} />
    </Card>
  );
};

const MESSAGES = {
  Pending: "Waiting for the Admin. Keep your phone on: the Admin will call your registered number.",
  Rejected: "The Admin did not approve this request.",
  Expired: "This request has expired.",
  Used: "This request was already used.",
};

export default function ForgotPassword({ navigation }) {
  const state = useLoad(async () => {
    const saved = JSON.parse((await AsyncStorage.getItem(STORAGE_KEY)) || "null");
    if (!saved) return { status: "None" };
    const { status } = await api("PasswordReset/status", "POST", { secret: saved.secret });
    return { ...saved, status };
  }, []);

  const startAgain = async () => {
    await AsyncStorage.removeItem(STORAGE_KEY);
    state.reload();
  };

  return (
    <Screen navigation={navigation} title="Forgot password" state={state}>
      {data =>
        data.status === "None" ? (
          <RequestForm onSent={state.reload} />
        ) : data.status === "Approved" ? (
          <NewPasswordForm secret={data.secret} onDone={() => navigation.goBack()} />
        ) : (
          <Card>
            <Title>{MESSAGES[data.status] || data.status}</Title>
            {data.status === "Pending" ? (
              <>
                <Sub>Read this code to the Admin when they call:</Sub>
                <Text selectable style={[styles.statValue, local.code]}>{data.callCode}</Text>
                <Button title="Check again" busy={state.loading} onPress={state.reload} />
              </>
            ) : null}
            <Button title="Start a new request" outline onPress={startAgain} />
          </Card>
        )
      }
    </Screen>
  );
}

const local = {
  code: {
    fontSize: 32, letterSpacing: 6, textAlign: "center", marginVertical: 14, color: colors.primary,
  },
};
