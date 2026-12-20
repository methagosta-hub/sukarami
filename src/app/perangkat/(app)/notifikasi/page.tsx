import { requirePerangkatContext } from "@/lib/perangkat";
import { NotificationListPage } from "@/components/perangkat/notification-center";

export default async function NotificationPage() {
  const context = await requirePerangkatContext();
  return <NotificationListPage context={context} />;
}
