import {reportHandler} from "@/lib/problem-report-server"

const handle=reportHandler()

export function POST(request:Request){
  return handle(request,process.env.MOBARAK_ISSUES_TOKEN)
}

export function OPTIONS(request:Request){
  return handle(request)
}
