import { useText } from "../../../preferences/preferencesContext";
import Pagination from "../../../shared/components/Pagination";
import RecordTable from "../../../shared/components/RecordTable";
import { usePagination } from "../../../shared/hooks/usePagination";
import { useParams } from "react-router-dom";
import { Plus, Pencil, Users } from "lucide-react";
import { PageHeader } from "../workspace/PageHeader";
import InstructorBackLink from "../workspace/InstructorBackLink";
import InstructorLink from "../workspace/InstructorLink";
import { StudentIdentity } from "./StudentIdentity";
import { useClassRoster } from "../workspace/useClassRoster";
import { useGradebook } from "../reports/useGradebook";
import { getLevel } from "../../../shared/curriculum/curriculumCatalog";
import AssignmentDeliveryTable from "../assignments/AssignmentDeliveryTable";
import { ClassArchiveAction, Departures, RemoveMember } from "./ClassroomActions";
import { mayAssign, mayManageClass } from "../workspace/assessmentPolicy";
import Gradebook from "../reports/Gradebook";
import ClassNavigation from "./ClassNavigation";
import ClassroomArchivedNotice from "./ClassroomArchivedNotice";
import ClassroomJoinCode from "./ClassroomJoinCode";
import ClassQuizzes from "../quizzes/ClassQuizzes";
import { StudentSearch } from "../reports/StudentProgressLinks";
import { filterStudents } from "../reports/filterStudents";
import { useInstructorParams } from "../workspace/useInstructorParams";
import ClassWorkArchiveFilter from "../workspace/ClassWorkArchiveFilter";

export default function ClassroomDetailPage() {
  const text = useText();
  const { classId } = useParams();
  const controls = useInstructorParams();
  const { params } = controls;
  const tab = ["assignments", "quizzes", "students", "gradebook"].includes(params.get("tab"))
    ? params.get("tab") : "assignments";
  const editing = Boolean(params.get("action"));
  const roster = useClassRoster(classId, tab, editing);
  const { classroom, students: members, assignments } = roster;
  const grades = useGradebook(classId, {
    enabled: tab === "gradebook" && Boolean(classroom),
    live: !classroom?.lockedAt,
    paused: editing,
  });
  const size = tab === "gradebook" ? grades.data?.students.length : members.length;
  const query = params.get("q") ?? "";
  const membersPage = usePagination(filterStudents(members, query), classId, controls);
  const setsControls = useInstructorParams("setsPage");
  const showArchived = setsControls.params.get("archived") === "1";
  const sets = classroom?.archivedAt ? assignments : assignments.filter(item => Boolean(item.archivedAt) === showArchived);
  const setsPage = usePagination(sets, classId, setsControls);
  const memberColumns = [
    { key: "name", title: text("Sinh viên"), layout: "primary", render: (member) => <StudentIdentity name={member.name} /> },
    { key: "email", title: text("Email"), layout: "secondary", render: (member) => member.email },
    ...(mayManageClass(classroom) ? [{ key: "actions", title: text("Thao tác"), layout: "actions",
      render: member => <RemoveMember classroom={classroom} member={member} reload={roster.reload} /> }] : []),
  ];
  if (!classroom)
    return (
      <div className="panel p-8">
        <h1 className="text-xl font-bold">{text("Không tìm thấy lớp học")}</h1>
        <InstructorBackLink />
      </div>
    );
  if (roster.error) return <div role="alert" className="panel space-y-3 p-6">
    <InstructorBackLink />
    <p>{text(roster.error)}</p>
    <button className="btn-secondary" type="button" onClick={roster.reload}>{text("Thử lại")}</button>
  </div>;
  if (roster.loading) return <p role="status">{text("Đang tải dữ liệu lớp học…")}</p>;
  return (
    <div className="mx-auto max-w-6xl">
      <InstructorBackLink />
      <PageHeader
        title={classroom.name}
      >
        <ClassArchiveAction key={classroom.id} classroom={classroom} reload={roster.reload} />
        {mayManageClass(classroom) && (
          <InstructorLink to={`/instructor/classes/${classId}/edit`} className="btn-secondary">
            <Pencil size={16} />
            {text("Sửa thông tin")}
          </InstructorLink>
        )}
      </PageHeader>
      <div className="instructor-detail-summary">
        <div className="instructor-detail-tags"><span>{text(getLevel(classroom.level)?.label ?? classroom.level)}</span>{size != null && <span><Users size={15} />{size} {text(" sinh viên")}</span>}</div>
        {classroom.lockedAt ? <span className="instructor-badge">{text("Đang khóa kỹ thuật", "Technical lock")}</span> : classroom.archivedAt ? (
          <span className="instructor-badge instructor-badge-closed">{text("Đã lưu trữ")}</span>
        ) : (
          <ClassroomJoinCode key={classId} classId={classId} />
        )}
      </div>
      {classroom.archivedAt && <ClassroomArchivedNotice />}
      {classroom.exportedAt && <p role="status" className="panel mb-5 p-4">{text("Đã xuất bảng điểm cuối. Lớp đã kết thúc đánh giá.", "Final grades exported. Assessment has ended.")}</p>}
      {classroom.description && <p className="mb-5 wrap-anywhere whitespace-pre-wrap text-sm text-slate-600">{classroom.description}</p>}
      <ClassNavigation classId={classId} active={tab} />
      <section id="class-panel">
        {tab === "gradebook" && <Gradebook key={classId} classroom={classroom} request={grades} members={members} refreshRoster={roster.refresh} />}
        {tab === "quizzes" && <ClassQuizzes key={classId} classId={classId} room={classroom} />}
        {tab === "assignments" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="w-full font-semibold sm:w-auto">{text("Bộ thử thách")} ({sets.length})</h2>
              {!classroom.archivedAt && <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-3">
                {mayAssign(classroom) && !showArchived && <InstructorLink className="btn-primary" to={`/instructor/classes/${classId}/assign`}>
                  <Plus size={17} />{text("Giao bài")}
                </InstructorLink>}
                <ClassWorkArchiveFilter controls={setsControls} />
              </div>}
            </div>
            <AssignmentDeliveryTable pagination={setsPage} classroom={classroom}
              emptyMessage={showArchived ? text("Chưa có bộ thử thách đã lưu trữ.", "No archived challenge sets.")
                : text("Lớp chưa có bộ thử thách")} />
          </div>
        )}
        {tab === "students" && (
          <div className="panel overflow-hidden">
            {members.length ? (
              <>
                <StudentSearch query={query} onQuery={(value) => controls.set("q", value, true)} />
                <RecordTable label={text("Sinh viên")} columns={memberColumns} rows={membersPage.items}
                  emptyMessage={text("Không tìm thấy sinh viên phù hợp.")} />
                <Pagination pagination={membersPage} />
              </>
            ) : (
              <div className="p-10 text-center">
                <Users size={32} className="mx-auto mb-3 text-slate-300" />
                <h2 className="font-semibold">{text("Chưa có sinh viên tham gia")}</h2>
              </div>
            )}
          </div>
        )}
        {tab === "students" && <Departures classroom={classroom} data={roster.departures} reload={roster.reload} />}
      </section>
    </div>
  );
}
