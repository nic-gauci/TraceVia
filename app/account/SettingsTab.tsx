import Link from "next/link";
import type { FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import RetentionPreview from "../RetentionPreview";
import TeamSettings from "../TeamSettings";
import type { Compliance, Organisation, Profile } from "./types";

type Props={
  user:User;profile:Profile|null;organisation:Organisation;role:string;compliance:Compliance|null;busy:string;canManageBilling:boolean;
  saveAccount:(event:FormEvent<HTMLFormElement>,section:"profile"|"organisation")=>Promise<void>;
  saveRetention:(event:FormEvent<HTMLFormElement>)=>Promise<void>;
  requestPrivacyAction:(requestType:"access"|"correction"|"deletion")=>Promise<void>;
};

/** Settings tab: profile, organisation, retention and privacy requests, and team access. */
export default function SettingsTab({user,profile,organisation,role,compliance,busy,canManageBilling,saveAccount,saveRetention,requestPrivacyAction}:Props){
  return <div className="dashboardTwoCol tabSection">
        <section className="dashboardPanel" id="profile-settings">
          <div className="panelHeading"><h2>Profile</h2><span className="memberBadge">{role}</span></div>
          <form className="settingsForm" onSubmit={event=>saveAccount(event,"profile")}>
            <div><label>First name<input name="first" defaultValue={profile?.first_name||""} required/></label><label>Last name<input name="last" defaultValue={profile?.last_name||""} required/></label></div>
            <label>Phone number<input name="phone" defaultValue={profile?.phone||""} placeholder="Optional"/></label>
            <button disabled={Boolean(busy)}>{busy==="profile"?"Saving…":"Save profile"}</button>
            <Link href="/account/change-password">Change password</Link>
          </form>
        </section>
        <section className="dashboardPanel" id="organisation-settings">
          <div className="panelHeading"><h2>Organisation</h2></div>
          <form className="settingsForm" onSubmit={event=>saveAccount(event,"organisation")}>
            <label>Organisation name<input name="organisation" defaultValue={organisation.name} required readOnly={!canManageBilling}/></label>
            {canManageBilling?<button disabled={Boolean(busy)}>{busy==="organisation"?"Saving…":"Save organisation"}</button>:<small>Only owners and admins can rename the organisation.</small>}
          </form>
          <div className="settingsResources"><Link href="/workspace?view=configuration">Onboarding templates</Link><Link href="/workspace?view=integrations">Sources and integration availability</Link></div>
        </section>
        <section className="dashboardPanel"><div className="panelHeading"><div><h2>Retention &amp; privacy rights</h2><p>This beta records retention preferences. Saving them does not schedule or run deletion. To ask for action on existing records, submit a deletion request.</p></div></div>{canManageBilling?<form className="settingsForm" onSubmit={saveRetention}><label>Retention period<select name="months" defaultValue={compliance?.retention_months||60}><option value="60">5 years</option><option value="72">6 years</option><option value="84">7 years</option><option value="120">10 years</option></select></label><button disabled={busy==="retention"}>{busy==="retention"?"Saving…":"Save retention"}</button></form>:<p className="settingsPermission">Retention controls are restricted to workspace owners and admins.</p>}<div className="privacyActions"><button disabled={Boolean(busy)} onClick={()=>requestPrivacyAction("access")}>Request data copy</button><button disabled={Boolean(busy)} onClick={()=>requestPrivacyAction("correction")}>Request correction</button><button className="dangerLink" disabled={Boolean(busy)} onClick={()=>requestPrivacyAction("deletion")}>Request deletion</button></div></section>
        {canManageBilling&&<RetentionPreview/>}
        <TeamSettings userId={user.id} role={role}/>
      </div>;
}
