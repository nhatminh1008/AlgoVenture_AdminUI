import { useActionToast } from "../../../shared/components/useActionToast";
import { useText } from "../../../preferences/preferencesContext";
import { useState } from "react";
import { listFeatureFlags, updateFeatureFlag } from "./featureFlagService";
import { useApiDataWithErrorToast } from "../../../shared/hooks/useApiDataWithErrorToast";
import { ApiFeedback } from "../../../shared/components/ApiFeedback";
import { AdminPageHeader } from "../AdminPageHeader";

import { featureTitles } from "./featureLabels";

const effects = {
  adaptive: ["Gợi ý mức tiếp theo khi học viên vượt mức Dễ. Không ảnh hưởng đến Gợi ý AI trên bản đồ.",
    "Suggest the next difficulty after clearing Easy. This does not affect AI Suggestions on the map."],
  practice: ["Hiện Gợi ý AI trên bản đồ và cho phép luyện thêm theo kết quả đã chơi.",
    "Show AI Suggestions on the map and allow extra practice based on past results."],
  sandbox: ["Cho phép mở mô phỏng với dữ liệu tùy chỉnh.", "Open the simulator with custom input."],
  xp: ["Ẩn điểm vẫn giữ nguyên cách tính điểm và thứ hạng.", "Hiding scores preserves scoring and rankings."],
  leaderboard: ["Cho phép xem bảng xếp hạng.", "Allow access to the leaderboard."],
  badges: ["Quản lý việc trao từng huy hiệu ở mục Thành tựu. Ẩn huy hiệu vẫn cho phép người chơi nhận thưởng.",
    "Manage individual awards under Achievements. Players can still earn hidden badges."],
  offline: ["Khi mất kết nối, dùng lại cấu hình đã lưu. Thử thách cần máy chủ cấp đề vẫn yêu cầu mạng.",
    "Reuse saved settings when disconnected. Server-issued challenges still require a connection."],
  bilingual: ["Cho phép đổi giữa tiếng Việt và tiếng Anh trong Unity.", "Allow Vietnamese and English selection in Unity."],
};

export default function FeatureFlagsPage() {
  const text = useText();
  const toast = useActionToast();
  const state = useApiDataWithErrorToast(listFeatureFlags, []);
  const [updatingFeatureId, setUpdatingFeatureId] = useState("");
  async function toggle(feature) {
    if (updatingFeatureId) return;
    setUpdatingFeatureId(feature.id);
    try {
      state.setData(await updateFeatureFlag(feature.id, !feature.enabled));
      toast(feature.enabled ? text("Tính năng đã tắt.") : text("Tính năng đã bật."));
    } catch (failure) {
      toast(failure.message, true);
    } finally {
      setUpdatingFeatureId("");
    }
  }
  return (
    <div className="mx-auto max-w-4xl">
      <AdminPageHeader title="Feature Toggles" />
      <ApiFeedback state={state} />
      <p className="mb-5 text-sm text-portal-muted">{text(
        "Game áp dụng thay đổi ở lần đồng bộ tiếp theo, thường trong khoảng một phút.",
        "Changes apply on the next game sync, usually within a minute.",
      )}</p>
      <div className="space-y-5">
        {["Learning", "Social", "System"].map((category) => (
          <section className="admin-feature-panel panel p-6" key={category}>
            <h2 className="mb-3 text-lg font-bold">{text({ Learning: "Học tập", Social: "Cộng đồng", System: "Hệ thống" }[category])}</h2>
            {state.data
              .filter((f) => f.category === category)
              .map((f) => {
                const title = Object.hasOwn(featureTitles, f.id) ? text(...featureTitles[f.id]) : f.title;
                return (
                  <div
                    className="admin-feature-row flex items-center justify-between gap-4 border-b border-slate-100 py-4 last:border-0"
                    key={f.id}
                  >
                    <div>
                      <h3 className="font-semibold">{title}</h3>
                      <p className="mt-1 text-sm text-slate-500">
                        {Object.hasOwn(effects, f.id) ? text(...effects[f.id]) : f.description}
                      </p>
                      {f.id === "xp" && state.data.some((item) => item.id === "leaderboard" && !item.enabled) &&
                        <p className="mt-1 text-sm font-medium">{text("Bảng xếp hạng đang tắt. Lựa chọn này sẽ áp dụng khi mở lại bảng.",
                          "The leaderboard is off. This setting applies when it reopens.")}</p>}
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={f.enabled}
                      aria-label={title}
                      disabled={!!updatingFeatureId}
                      className="admin-feature-switch"
                      onClick={() => toggle(f)}
                    >
                      <span aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
          </section>
        ))}
      </div>
    </div>
  );
}
