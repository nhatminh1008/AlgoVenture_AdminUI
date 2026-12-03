import { useText } from "../../../preferences/preferencesContext";

export default function ClassWorkArchiveFilter({ controls }) {
  const text = useText();
  return <select className="field w-auto" aria-label={text("Trạng thái bài giao", "Assignment status")}
    value={controls.params.get("archived") === "1" ? "1" : ""}
    onChange={(event) => controls.set("archived", event.target.value, true)}>
    <option value="">{text("Danh sách chính", "Main list")}</option>
    <option value="1">{text("Đã lưu trữ")}</option>
  </select>;
}
