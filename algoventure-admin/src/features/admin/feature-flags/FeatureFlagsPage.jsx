import { useActionToast } from "../../../shared/components/useActionToast";
import { useText } from "../../../preferences/preferencesContext";
import { useState } from "react";
import { listFeatureFlags, updateFeatureFlag } from "./featureFlagService";
import { useApiDataWithErrorToast } from "../../../shared/hooks/useApiDataWithErrorToast";
import { ApiFeedback } from "../../../shared/components/ApiFeedback";
import { AdminPageHeader } from "../AdminPageHeader";

const featureTitles = {
  adaptive: "Độ khó thích ứng",
  sandbox: "Thực hành tự do",
  xp: "Phần thưởng điểm kinh nghiệm",
  practice: "Chế độ luyện tập",
  leaderboard: "Bảng xếp hạng",
  badges: "Thành tích và huy hiệu",
  offline: "Chế độ ngoại tuyến",
  bilingual: "Hỗ trợ song ngữ",
};

const effects = {
  adaptive: ["Gợi ý bài luyện dựa trên kết quả trước đó.", "Recommend practice based on previous performance."],
  sandbox: ["Cho phép mở mô phỏng với dữ liệu tùy chỉnh.", "Open the simulator with custom input."],
  xp: ["Hiển thị điểm thưởng trong game.", "Show game reward points."],
  practice: ["Cho phép mở phần luyện tập.", "Allow access to practice."],
  leaderboard: ["Cho phép xem bảng xếp hạng.", "Allow access to the leaderboard."],
  badges: ["Hiển thị huy hiệu trong hồ sơ người chơi.", "Show badges in player profiles."],
  offline: ["Cho phép mở lại màn đã lưu khi mất kết nối.", "Allow cached levels when the connection drops."],
  bilingual: ["Cho phép chọn VN hoặc EN trong Unity.", "Allow VN and EN selection in Unity."],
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
      <div className="space-y-5">
        {["Learning", "Social", "System"].map((category) => (
          <section className="admin-feature-panel panel p-6" key={category}>
            <h2 className="mb-3 text-lg font-bold">{text({ Learning: "Học tập", Social: "Cộng đồng", System: "Hệ thống" }[category])}</h2>
            {state.data
              .filter((f) => f.category === category)
              .map((f) => {
                const title = text(featureTitles[f.id] ?? f.title, f.title);
                return (
                  <div
                    className="admin-feature-row flex items-center justify-between gap-4 border-b border-slate-100 py-4 last:border-0"
                    key={f.id}
                  >
                    <div>
                      <h3 className="font-semibold">{title}</h3>
                      <p className="mt-1 text-sm text-slate-500">
                        {effects[f.id] ? text(...effects[f.id]) : f.description}
                      </p>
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
