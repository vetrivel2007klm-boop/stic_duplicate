import "server-only";
import type { Internship, Project } from "@prisma/client";

/** The project list/detail shape, including internship counts by status. */
export function formatProject(project: Project & { internships: Pick<Internship, "status">[] }) {
  const total = project.internships.length;
  return {
    id: project.id,
    project_name: project.name,
    project_status: project.status === "ONGOING",
    status: project.status,
    des: project.des,
    student_count: total,
    total_count: total,
    pending_count: project.internships.filter((i) => i.status === "VPENDING").length,
    active_count: project.internships.filter((i) => i.status === "ONGOING").length,
    completed_count: project.internships.filter((i) => i.status === "COMPELETED").length,
  };
}
