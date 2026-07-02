import { supabase } from "@/integrations/supabase/client";

/**
 * Permanently delete a member and every related record.
 * Attendance / payments / memberships are removed automatically by the
 * ON DELETE CASCADE foreign keys defined on those tables. This helper also
 * clears the member's photo folder in the `member-photos` storage bucket.
 */
export async function deleteMemberWithAssets(memberId: string) {
  // Remove any photos stored under this member's folder.
  try {
    const { data: files } = await supabase.storage.from("member-photos").list(memberId);
    if (files && files.length > 0) {
      const paths = files.map((f) => `${memberId}/${f.name}`);
      await supabase.storage.from("member-photos").remove(paths);
    }
  } catch {
    // Ignore storage errors — the DB delete is the source of truth.
  }

  const { error } = await supabase.from("members").delete().eq("id", memberId);
  if (error) throw error;
}

export type MemberEditInput = {
  full_name: string;
  phone: string;
  address: string;
  date_of_birth: string;
  gender: string;
  emergency_contact: string;
  notes: string;
};

export async function updateMemberProfile(memberId: string, input: MemberEditInput) {
  const { error } = await supabase
    .from("members")
    .update({
      full_name: input.full_name,
      phone: input.phone || null,
      address: input.address || null,
      date_of_birth: input.date_of_birth || null,
      gender: input.gender || null,
      emergency_contact: input.emergency_contact || null,
      notes: input.notes || null,
    })
    .eq("id", memberId);
  if (error) throw error;
}
