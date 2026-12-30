import React, { useState } from "react";
import { Text, TouchableOpacity } from "react-native";
import { download } from "../screens/Assessment/academicApi";
import colors from "../screens/utils/colors";

/** Shown next to a payment; appears only after the payment is confirmed. */
export default function ReceiptButton({ paymentId, status }) {
  const [busy, setBusy] = useState(false);
  if (status !== "accepted" || !paymentId) return null;

  const save = async () => {
    setBusy(true);
    await download(`Receipt/${paymentId}`, `Receipt_${paymentId}.pdf`);
    setBusy(false);
  };
  return (
    <TouchableOpacity onPress={save} disabled={busy} style={{ marginTop: 6 }}
      accessibilityRole="button">
      <Text style={{ color: colors.primary, fontSize: 12, fontWeight: "700" }}>
        {busy ? "Saving..." : "Download receipt"}
      </Text>
    </TouchableOpacity>
  );
}
