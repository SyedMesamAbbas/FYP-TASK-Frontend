import axios from "axios";
import { Linking } from "react-native";
import { BASE_URL } from "../config/api";

// Uploaded files are private. The API returns a link that works for ten
// minutes if the signed-in user may see the file.
export async function getFileLink(path) {
  const response = await axios.get(`${BASE_URL}/Files/link`, { params: { path } });
  return BASE_URL.replace(/\/api\/?$/i, "") + response.data.url;
}

export async function openFile(path) {
  await Linking.openURL(await getFileLink(path));
}
