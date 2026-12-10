import type { Metadata } from "next";
import { AvailabilityView } from "@/components/assistant/availability-view";
import {
  declareAbsenceAction,
  stopAbsenceAction,
} from "@/lib/actions/assistant/availability";
import { requireAssistantView } from "@/lib/auth/dal";
import { dayOf } from "@/lib/availability/rules";
import { listAbsences } from "@/lib/availability/server";

export const metadata: Metadata = { title: "Ma disponibilité" };
export const dynamic = "force-dynamic";

export default async function AssistantAvailabilityPage() {
  // Le rôle est revérifié ici : un layout ne se rejoue pas à chaque navigation.
  const assistant = await requireAssistantView();

  return (
    <AvailabilityView
      absences={await listAbsences([assistant.id])}
      today={dayOf(new Date())}
      declareAction={declareAbsenceAction}
      stopAction={stopAbsenceAction}
    />
  );
}
