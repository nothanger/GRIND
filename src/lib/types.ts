export type Subject={id:string;name:string}
export type Grade={id:string;subject_id:string;title:string;assessment_date:string;score:number;out_of:number;coefficient:number;awarded_amount:number;deleted_at:string|null}
export type Focus={id:string;subject_id:string;label:string;planned_minutes:number;state:'active'|'paused'|'completed'|'canceled';started_at:string;running_since:string|null;worked_seconds:number;paid_minutes:number;day:string|null;evidence:string|null}
export type Transaction={id:string;correction_of?:string|null;event_key:string;kind:string;amount:number;xp_delta:number;label:string;day:string;created_at:string}
export type Reward={code:string;label:string;description:string;price:number;weekend_only:boolean;active:boolean}
export type Purchase={id:string;reward_code:string;price_paid:number;status:'available'|'used'|'refunded'}
export type Snapshot={server_now:string;profile:{display_name:string;season_start:string};subjects:Subject[];grades:Grade[];sessions:Focus[];transactions:Transaction[];purchases:Purchase[];rewards:Reward[];balance:{net_balance:number;available_balance:number;xp:number}}
export type ActionArgs={
 subject_create:{name:string};profile_update:{display_name:string};
 focus_start:{subject_id:string;planned_minutes:number;label:string};
 focus_pause:{session_id:string};focus_resume:{session_id:string};focus_cancel:{session_id:string};
 focus_finish:{session_id:string;evidence:string;own_work:boolean;effective_minutes:number;bonuses:Record<string,{selected:true;evidence:string}>};
 grade_upsert:{grade_id:string|null;subject_id:string;title:string;assessment_date:string;score:number;out_of:number;coefficient:number};grade_delete:{grade_id:string};
 purchase:{reward_code:string};purchase_redeem:{purchase_id:string};purchase_refund:{purchase_id:string}
}
