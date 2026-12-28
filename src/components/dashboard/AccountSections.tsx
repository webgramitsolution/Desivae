import { HINTS, lookupKey, lookupPlace } from "@/components/location/PostcodeForm";
import { useDeliveryLocation } from "@/contexts/DeliveryLocationContext";
import { getSavedAddresses, type AccountAddress } from "@/lib/accountAddresses";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { Bell, Check, CircleHelp, Globe, House, Link2, MapPin, Package, Pencil, Plus, Shield, Star, Ticket, Trash2, Truck, UserRound, Wallet, Briefcase } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { cn } from "@/lib/utils";

const panel = "rounded-xl border border-[#d3d9cd] bg-white p-4 sm:p-5";
const primary = "bg-[#26382f] text-white hover:bg-[#1a2820]";
const heading = "font-serif font-bold text-[#26382f]";
const field = "h-10 w-full rounded-md border bg-white px-3 text-sm";

/** Sage page banner used by every account page: title + line on the left, artwork on the right. */
export function AccountHero({ title, description, image, accentDescription = false }: {
  title: ReactNode; description: string; image: string; accentDescription?: boolean;
}) {
  return <section className="relative isolate flex min-h-[8.5rem] items-center overflow-hidden rounded-2xl border border-[#d3d9cd] bg-gradient-to-r from-[#f7f5ef] via-[#e4e8df] to-[#e4e8df] px-5 py-6 sm:min-h-[11.5rem] sm:px-9">
    <div aria-hidden className="absolute inset-y-0 right-0 -z-10 w-[52%] sm:w-[54%]">
      <img src={image} alt="" fetchPriority="high" className="h-full w-full object-cover object-right" />
      <div className="absolute inset-y-0 left-0 w-2/5 bg-gradient-to-r from-[#e4e8df] to-transparent" />
    </div>
    <div className="max-w-[56%] sm:max-w-[48%]">
      <h1 className="break-words font-serif text-2xl font-bold leading-tight text-[#26382f] sm:text-[2rem]">{title}</h1>
      <p className={cn("mt-2 text-sm sm:text-base", accentDescription ? "font-medium text-[#26382f]" : "text-muted-foreground")}>{description}</p>
    </div>
  </section>;
}

export function OrderProgress({ status, placedAt }: { status: string; placedAt?: string }) {
  const cancelled = status === "cancelled";
  const stages = cancelled ? ["Order Placed", "Cancelled"] : status === "delivered"
    ? ["Order Placed", "Packed", "Shipped", "Delivered"]
    : ["Order Placed", status === "processing" ? "Processing" : "Packed", "Shipped", "Out for Delivery", "Delivered"];
  const index = ({ processing: 1, packed: 1, shipped: 2, out_for_delivery: 3, delivered: 3, cancelled: 1 } as Record<string, number>)[status] ?? 0;
  return <ol aria-label="Order progress" className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:gap-0">
    {stages.map((stage, position) => <li key={stage} aria-current={position === index ? "step" : undefined}
      className="flex flex-1 items-center gap-2 text-xs sm:flex-col sm:items-start">
      <span className="flex items-center sm:w-full">
        <span className={cn("grid h-5 w-5 shrink-0 place-items-center rounded-full bg-muted", position <= index && "bg-[#26382f] text-white")}>
          {position <= index ? <Check size={13} /> : <span className="h-1 w-1 rounded-full bg-muted-foreground" />}
        </span>
        {position < stages.length - 1 && <span className={cn("hidden h-px flex-1 bg-muted sm:block", position < index && "bg-[#26382f]")} />}
      </span>
      <span>{stage}{position === 0 && placedAt && <time className="block text-[11px] text-muted-foreground" dateTime={placedAt}>{new Date(placedAt).toLocaleDateString("en-US", { day: "numeric", month: "short" })}</time>}</span>
    </li>)}
  </ol>;
}

const addressFields = [
  ["name", "Full Name", "text"], ["phone", "Phone Number", "tel"], ["postalCode", "", "text"],
  ["state", "State", "text"], ["city", "City", "text"], ["street", "House number, building and street", "text"], ["landmark", "Landmark (optional)", "text"],
] as const;
const addressTypes = { Home: House, Office: Briefcase, Other: MapPin };
type LegacyAddress = { full_name: string | null; phone: string | null; postal_code: string | null; address: string | null; state: string | null; city: string | null } | null | undefined;
const emptyAddress: AccountAddress = { id: "", type: "Home", name: "", phone: "", postalCode: "", state: "", city: "", street: "", landmark: "", isDefault: false };

export function AccountAddresses({ user, profile, onSelect, editSelection }: {
  user: User; profile: LegacyAddress; onSelect?: (address: AccountAddress) => void; editSelection?: { address: AccountAddress } | null;
}) {
  const { toast } = useToast();
  const saved: AccountAddress[] = Array.isArray(user.user_metadata["saved_addresses"]) ? getSavedAddresses(user) : profile?.address ? [{
    ...emptyAddress, id: "legacy", name: profile.full_name ?? "", phone: profile.phone ?? "", postalCode: profile.postal_code ?? "",
    state: profile.state ?? "", city: profile.city ?? "", street: profile.address, isDefault: true,
  }] : [];
  const [local, setLocal] = useState<AccountAddress[] | null>(null);
  const addresses = local ?? saved;
  const [draft, setDraft] = useState<AccountAddress | null>(null);
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);
  const [pinResult, setPinResult] = useState("");
  const { country } = useDeliveryLocation();
  const codeHint = HINTS[country];
  useEffect(() => {
    if (editSelection) { setPinResult(""); setDraft(editSelection.address); }
  }, [editSelection]);

  async function persist(next: AccountAddress[], selected?: AccountAddress) {
    const normalized = next.length && !next.some(address => address.isDefault)
      ? next.map((address, index) => ({ ...address, isDefault: index === 0 })) : next;
    setSaving(true);
    const { error } = await supabase.auth.updateUser({ data: { saved_addresses: normalized } });
    setSaving(false);
    if (error) { toast({ title: error.message, variant: "destructive" }); return; }
    setLocal(normalized);
    setDraft(null);
    if (selected) onSelect?.(selected);
    toast({ title: "Saved addresses updated" });
  }

  async function checkPincode() {
    const key = draft && lookupKey(country, draft.postalCode);
    if (!key) { setPinResult(`Enter a valid ${codeHint.label.toLowerCase()}, ${codeHint.placeholder}`); return; }
    const pin = draft.postalCode;
    const draftId = draft.id;
    setChecking(true);
    const place = await lookupPlace(country, key).catch(() => null);
    setChecking(false);
    if (!place) { setPinResult(`We couldn’t find this ${codeHint.label.toLowerCase()}. You can still fill in the address yourself.`); return; }
    setPinResult(`${place.city}, ${place.state}`);
    setDraft(current => current?.postalCode === pin && current.id === draftId ? { ...current, city: place.city || current.city, state: place.state || current.state } : current);
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (!draft || saving) return;
    const next = { ...draft, id: draft.id || crypto.randomUUID() };
    const remaining = addresses.filter(address => address.id !== next.id)
      .map(address => next.isDefault ? { ...address, isDefault: false } : address);
    void persist([...remaining, next], next);
  }

  return <section className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      {onSelect ? <h2 className={cn(heading, "text-xl")}>Delivery Address</h2> : <div className="w-full"><AccountHero title="My Addresses" description="Manage your saved delivery addresses." image="/cdn/account-addresses-hero.webp?v=2" /></div>}
      <Button className={cn(primary, "w-full sm:ml-auto sm:w-auto")} onClick={() => { setPinResult(""); setDraft({ ...emptyAddress, name: profile?.full_name ?? "" }); }}><Plus size={16} className="mr-2" />Add New Address</Button>
    </div>
    {!onSelect && !addresses.length && <p className={panel}>You haven’t saved a delivery address.</p>}
    {!onSelect && [...addresses].sort((a, b) => Number(b.isDefault) - Number(a.isDefault)).map(address => {
      const Icon = addressTypes[address.type];
      return <article key={address.id} className={cn(panel, "flex flex-wrap items-start gap-3", address.isDefault && "border-[#b58d5b] bg-[#f7f5ef]")}>
        <span className="rounded-full bg-[#e4e8df] p-3 text-[#26382f]"><Icon size={21} /></span>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">{address.type} {address.isDefault && <span className="ml-1 rounded bg-success/10 px-2 py-1 text-xs text-success">Default</span>}</h2>
          <p className="mt-1 text-sm">{address.name}</p><p className="text-sm">{[address.street, address.landmark, address.city, address.state, address.postalCode].filter(Boolean).join(", ")}</p>
          <p className="text-sm">{address.phone}</p>
        </div>
        <div className="flex flex-wrap gap-1">
          <Button variant="ghost" size="sm" disabled={saving} onClick={() => { setPinResult(""); setDraft(address); }}><Pencil size={14} className="mr-1" />Edit</Button>
          <Button variant="ghost" size="sm" disabled={saving} onClick={() => { if (window.confirm("Remove this saved address?")) void persist(addresses.filter(item => item.id !== address.id)); }}><Trash2 size={14} className="mr-1" />Remove</Button>
        </div>
      </article>;
    })}
    <Dialog open={!!draft} onOpenChange={open => { if (!open && !saving) setDraft(null); }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-xl border-[#d3d9cd] bg-white max-sm:bottom-0 max-sm:top-auto max-sm:translate-y-0 max-sm:rounded-b-none sm:max-w-3xl">
        <DialogHeader><DialogTitle className={cn(heading, "text-2xl")}>{draft?.id ? "Edit Address" : "Add New Address"}</DialogTitle></DialogHeader>
        {draft && <form onSubmit={save} className="grid gap-5 sm:grid-cols-[12rem_minmax(0,1fr)]">
          <div className="grid grid-cols-3 content-start gap-2 sm:grid-cols-1 sm:border-r sm:border-[#d3d9cd] sm:pr-4">
            {Object.entries(addressTypes).map(([type, Icon]) => <Button type="button" key={type} variant="outline" aria-pressed={draft.type === type}
              className={cn("h-auto flex-col gap-1 py-3", draft.type === type && "border-[#26382f] bg-[#f7f5ef] text-[#26382f]")}
              onClick={() => setDraft({ ...draft, type: type as AccountAddress["type"] })}><Icon size={19} />{type}</Button>)}
          </div>
          <div className="space-y-4"><div className="grid gap-3 sm:grid-cols-2">
            {addressFields.map(([key, label, type]) => <div key={key} className={cn("space-y-1", key === "street" && "sm:col-span-2")}>
              <Label htmlFor={`address-${key}`}>{key === "postalCode" ? codeHint.label : label}</Label>
              <div className="flex gap-2">
                <Input id={`address-${key}`} type={type} placeholder={key === "postalCode" ? codeHint.placeholder : undefined}
                  pattern={key === "phone" ? "[0-9+\\-\\s\\(\\)]{7,20}" : undefined} title={key === "phone" ? "Enter a valid phone number" : undefined}
                  required={key !== "landmark"} value={draft[key]} onChange={event => {
                    if (key === "postalCode") setPinResult("");
                    setDraft({ ...draft, [key]: event.target.value });
                  }} />
                {key === "postalCode" && <Button type="button" className={primary} disabled={checking} onClick={checkPincode}>Check</Button>}
              </div>
              {key === "postalCode" && pinResult && <p role="status" className="text-xs">{pinResult}</p>}
            </div>)}
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.isDefault} onChange={event => setDraft({ ...draft, isDefault: event.target.checked })} />Save as default address</label>
          <Button className={cn(primary, "w-full")} disabled={saving}>{saving ? "Saving…" : "Save Address"}</Button></div>
        </form>}
      </DialogContent>
    </Dialog>
  </section>;
}

type Review = Tables<"product_reviews"> & { products: Pick<Tables<"products">, "name" | "images" | "slug"> | null };
export function AccountReviews({ userId }: { userId: string }) {
  const { toast } = useToast();
  const [reviews, setReviews] = useState<Review[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [filter, setFilter] = useState("All Reviews");
  const [edit, setEdit] = useState<Review | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let current = true;
    supabase.from("product_reviews").select("*, products(name, images, slug)").eq("user_id", userId).order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (!current) return;
        if (error) setLoadError(error.message);
        setReviews(data ?? []);
      });
    return () => { current = false; };
  }, [userId]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!edit) return;
    setSaving(true);
    const { data, error } = await supabase.from("product_reviews").update({
      rating: edit.rating, review_title: edit.review_title, review_text: edit.review_text,
    }).eq("id", edit.id).eq("user_id", userId).select("*, products(name, images, slug)").single();
    setSaving(false);
    if (error) { toast({ title: error.message, variant: "destructive" }); return; }
    setReviews(current => current?.map(review => review.id === data.id ? data : review) ?? []);
    setEdit(null);
    toast({ title: "Review updated" });
  }

  async function remove(review: Review) {
    if (!window.confirm("Delete this review?")) return;
    const { error } = await supabase.from("product_reviews").delete().eq("id", review.id).eq("user_id", userId);
    if (error) { toast({ title: error.message, variant: "destructive" }); return; }
    setReviews(current => current?.filter(item => item.id !== review.id) ?? []);
    toast({ title: "Review removed" });
  }

  const list = reviews ?? [];
  const visible = list.filter(review => filter === "All Reviews" || (review.is_approved ? filter === "Published" : filter === "Pending"));
  return <section className="space-y-4">
    <AccountHero title="My Reviews" description="Read and manage the reviews you’ve shared." image="/cdn/account-reviews-hero.webp?v=2" />
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="space-y-3">
        <div className="flex overflow-x-auto rounded-lg border bg-white p-1">
          {["All Reviews", "Published", "Pending"].map(tab => <Button key={tab} variant="ghost" aria-pressed={tab === filter}
            className={cn("shrink-0 rounded-none border-b-2 border-transparent", tab === filter && "border-[#26382f] text-[#26382f]")} onClick={() => setFilter(tab)}>{tab} ({tab === "All Reviews" ? list.length : list.filter(review => !!review.is_approved === (tab === "Published")).length})</Button>)}
        </div>
        {loadError && <p className={panel} role="alert">{loadError}</p>}
        {!loadError && (!reviews ? <p>Loading reviews…</p> : !visible.length && <p className={panel}>No reviews in this view.</p>)}
        {visible.map(review => {
          const productUrl = review.product_id ? `/product/${encodeURIComponent(review.products?.slug || review.product_id)}` : null;
          const productName = review.products?.name ?? "Product review";
          const thumbnail = review.products?.images?.[0];
          return <article className={cn(panel, "grid grid-cols-[auto_minmax(0,1fr)] gap-3 sm:gap-4")} key={review.id}>
          {productUrl && thumbnail ? <Link to={productUrl} aria-label={productName}><img className="h-20 w-20 rounded-lg object-cover sm:h-24 sm:w-24" src={thumbnail} alt="" loading="lazy" /></Link> :
          <span aria-hidden className="grid h-20 w-20 place-items-center rounded-lg bg-[#f7f5ef] text-[#26382f]"><Star size={21} /></span>}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold">{productUrl ? <Link to={productUrl} className="hover:text-[#26382f]">{productName}</Link> : productName}</h2><span className={cn("rounded px-2 py-1 text-xs", review.is_approved ? "bg-success/10 text-success" : "bg-warning/10 text-warning")}>{review.is_approved ? "Published" : "Pending"}</span></div>
            <p className="mt-1 text-xs text-muted-foreground"><time dateTime={review.created_at}>{new Date(review.created_at).toLocaleDateString("en-US", { dateStyle: "medium" })}</time></p>
            <p aria-label={`${review.rating} out of 5 stars`} className="my-1 flex text-warning">{[1, 2, 3, 4, 5].map(star => <Star key={star} size={16} fill={star <= review.rating ? "currentColor" : "none"} />)}</p>
            {review.review_title && <p className="font-medium">{review.review_title}</p>}<p className="text-sm text-muted-foreground">{review.review_text}</p>
            <div className="mt-2 flex flex-wrap gap-1">{review.photos?.map((photo, index) => <img key={index} src={photo} alt="" className="h-12 w-12 rounded object-cover" loading="lazy" />)}</div>
          </div>
          <div className="col-span-2 flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setEdit(review)}>Edit</Button>
            <Button variant="outline" size="sm" onClick={() => remove(review)}>Delete</Button>
          </div>
        </article>;
        })}
      </div>
      <aside className={cn(panel, "lg:sticky lg:top-0")}><h2 className={cn(heading, "text-xl")}>Overall Rating</h2><p className="mt-2 text-3xl font-bold">{list.length ? (list.reduce((sum, review) => sum + review.rating, 0) / list.length).toFixed(1) : "—"}<span className="text-sm font-normal"> / 5</span></p><p className="text-sm text-muted-foreground">{list.length} reviews</p>
        <div className="mt-4 space-y-2">{[5, 4, 3, 2, 1].map(star => {
          const count = list.filter(review => review.rating === star).length;
          return <div key={star} className="grid grid-cols-[3rem_1fr_1rem] items-center gap-2 text-xs">
            <span>{star} star</span><progress className="h-2 w-full overflow-hidden rounded [&::-webkit-progress-bar]:bg-[#e4e8df] [&::-webkit-progress-value]:bg-[#26382f]" value={count} max={list.length || 1} aria-label={`${star} star reviews`} /><span>{count}</span>
          </div>;
        })}</div></aside>
    </div>
    <Dialog open={!!edit} onOpenChange={open => { if (!open && !saving) setEdit(null); }}>
      <DialogContent><DialogHeader><DialogTitle>Edit Review</DialogTitle></DialogHeader>
        {edit && <form className="space-y-3" onSubmit={save}>
          <Label htmlFor="review-rating">Rating</Label><select id="review-rating" className={field} value={edit.rating} onChange={event => setEdit({ ...edit, rating: Number(event.target.value) })}>{[1, 2, 3, 4, 5].map(rating => <option key={rating} value={rating}>{rating} / 5</option>)}</select>
          <Label htmlFor="review-title">Title</Label><Input id="review-title" maxLength={150} value={edit.review_title ?? ""} onChange={event => setEdit({ ...edit, review_title: event.target.value })} />
          <Label htmlFor="review-body">Review</Label><textarea id="review-body" className="w-full rounded-md border p-3" rows={4} maxLength={2000} value={edit.review_text ?? ""} onChange={event => setEdit({ ...edit, review_text: event.target.value })} />
          <Button className={primary} disabled={saving}>Save Review</Button>
        </form>}
      </DialogContent>
    </Dialog>
  </section>;
}

const settingsTabs = [
  ["Profile", UserRound], ["Security", Shield], ["Notifications", Bell], ["Preferences", Globe], ["Connected Accounts", Link2],
] as const;

export function AccountSettings({ user, profileContent, openAddresses, openSupport }: {
  user: User; profileContent: ReactNode; openAddresses: () => void; openSupport: () => void;
}) {
  const [tab, setTab] = useState("Profile");
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const previous = user.user_metadata["account_preferences"];
  const [language, setLanguage] = useState<string>(previous?.language === "hi" ? "hi" : "en");
  const [birthday, setBirthday] = useState<string>(typeof previous?.birthday === "string" ? previous.birthday : "");
  const [offers, setOffers] = useState(previous?.offers === true);
  const addresses = getSavedAddresses(user);
  const [defaultAddress, setDefaultAddress] = useState(addresses.find(address => address.isDefault)?.id ?? "");

  async function savePreferences(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    const addressUpdate = defaultAddress && addresses.some(address => address.id === defaultAddress)
      ? { saved_addresses: addresses.map(address => ({ ...address, isDefault: address.id === defaultAddress })) } : {};
    const { error } = await supabase.auth.updateUser({ data: { account_preferences: { language, birthday, offers }, ...addressUpdate } });
    setSaving(false);
    toast(error ? { title: error.message, variant: "destructive" } : { title: "Account preferences saved" });
  }
  const preferencesForm = (
    <form className={cn(panel, "space-y-3")} onSubmit={savePreferences}>
      <h2 className={cn(heading, "text-xl")}>Default Preferences</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1 text-sm"><span>Default Delivery Address</span><select className={field} value={defaultAddress} onChange={event => setDefaultAddress(event.target.value)}><option value="" disabled>{addresses.length ? "Choose an address" : "No saved addresses"}</option>{addresses.map(address => <option key={address.id} value={address.id}>{address.type} · {address.city} {address.postalCode}</option>)}</select></label>
        <label className="space-y-1 text-sm"><span>Preferred language</span><select className={field} value={language} onChange={event => setLanguage(event.target.value)}><option value="en">English</option><option value="hi">Hindi</option></select></label>
        <label className="space-y-1 text-sm"><span>Date of birth (optional)</span><Input type="date" value={birthday} onChange={event => setBirthday(event.target.value)} /></label>
      </div>
      <p className="text-sm text-muted-foreground">Set your default delivery address in My Addresses. Store prices are in US dollars, shown in your country's currency.</p>
      <div className="flex flex-wrap gap-2"><Button className={primary} disabled={saving}>Save Preferences</Button><Button type="button" variant="outline" onClick={openAddresses}>Manage Addresses</Button></div>
    </form>
  );
  return <section className="space-y-4">
    <AccountHero title="Account Settings" description="Manage your profile, security and preferences." image="/cdn/account-settings-hero.webp?v=2" />
    <div className="flex overflow-x-auto rounded-xl border bg-white">
      {settingsTabs.map(([name, Icon]) => <Button key={name} variant="ghost" aria-pressed={tab === name} onClick={() => setTab(name)}
        className={cn("h-auto flex-1 shrink-0 flex-col gap-1 rounded-none border-b-2 border-transparent p-3", tab === name && "border-[#26382f] text-[#26382f]")}><Icon size={19} />{name}</Button>)}
    </div>
    {tab === "Profile" && <>
      {profileContent}
      {preferencesForm}
      <div className={cn(panel, "bg-[#e4e8df]")}><h2 className={cn(heading, "text-xl")}>Delete Account</h2><p className="my-2 text-sm">Contact support to request account deletion.</p><Button variant="outline" onClick={openSupport}>Contact Support</Button></div>
    </>}
    {tab === "Security" && <div className={panel}><h2 className={cn(heading, "text-xl")}>Password</h2><ChangePassword /></div>}
    {tab === "Notifications" && <form className={cn(panel, "space-y-3")} onSubmit={savePreferences}>
      <h2 className={cn(heading, "text-xl")}>Communication Preferences</h2>
      <label className="flex items-center justify-between gap-3 rounded-md border p-3 text-sm"><span><strong>Promotions and offers</strong><span className="block text-muted-foreground">Record whether you’d like to hear about offers.</span></span><input type="checkbox" checked={offers} onChange={event => setOffers(event.target.checked)} /></label>
      <p className="text-sm text-muted-foreground">Visit My Orders for current shipping and delivery updates.</p>
      <Button className={primary} disabled={saving}>Save Preferences</Button>
    </form>}
    {tab === "Preferences" && preferencesForm}
    {tab === "Connected Accounts" && <div className={panel}><h2 className={cn(heading, "text-xl")}>Sign-in Methods</h2>
      <ul className="mt-3 divide-y">{user.identities?.map(identity => <li key={identity.id} className="flex justify-between py-3 capitalize"><span>{identity.provider}</span><span className="text-sm text-success">Connected</span></li>)}</ul>
      {!user.identities?.length && <p className="mt-2 text-sm">No connected providers are available.</p>}
    </div>}
  </section>;
}

// Signed-in users change their password directly (no reset e-mails on this site).
export function ChangePassword() {
  const { toast } = useToast();
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (password.length < 8) { toast({ title: "Use at least 8 characters", variant: "destructive" }); return; }
    setSaving(true);
    const { error } = await supabase.auth.updateUser({ password, data: { guest: false } });
    setSaving(false);
    if (error) { toast({ title: error.message, variant: "destructive" }); return; }
    setPassword("");
    toast({ title: "Password updated" });
  };
  return (
    <form onSubmit={save} className="mt-2 flex max-w-sm flex-col gap-2">
      <Label htmlFor="new-password">New password</Label>
      <Input id="new-password" type="password" autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
      <Button type="submit" disabled={saving} className={primary}>{saving ? "Saving…" : "Update password"}</Button>
    </form>
  );
}
