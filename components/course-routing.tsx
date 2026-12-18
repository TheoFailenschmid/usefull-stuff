import { courses } from "@/data/courses"

export const tools = courses.flatMap((course) =>
  course.tools.map((tool) => ({
    ...tool,
    course: course.id,
  }))
)
