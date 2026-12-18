import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardAction,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { courses } from "@/data/courses"
import Link from "next/link"

export default async function Page({
  params,
}: {
  params: Promise<{ course: string }>
}) {
  const { course: courseId } = await params
  const course = courses.find((c) => c.id === courseId)

  return (
    <div className="min-h-screen">
      <div className="mt-4">
        {course?.tools.map((tool) => (
          <Link key={tool.id} href={`/${course.id}/${tool.id}`}>
            <Card className="mb-4 cursor-pointer">
              <CardHeader>
                <CardAction>
                  <Badge>{course.id}</Badge>
                </CardAction>
                <CardTitle>{tool.name}</CardTitle>
                <CardDescription>{tool.description}</CardDescription>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  )
}

export function generateStaticParams() {
  return courses.map((course) => ({
    course: course.id,
  }))
}
