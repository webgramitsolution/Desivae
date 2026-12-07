import { useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Plus, Pencil, Trash2, Loader2, Image as ImageIcon, ArrowUp, ArrowDown } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { ImageUpload } from "@/components/admin/ImageUpload";
import { SignedImage } from "@/components/common/SignedImage";

/** Dista-style hero: each slide is just artwork + a link. Text belongs in the image. */
interface HeroSlide {
  id: string;
  title: string | null;
  image_url: string;
  mobile_image_url: string | null;
  cta_link: string | null;
  sort_order: number | null;
  is_active: boolean | null;
}

const emptyForm = { title: "", image_url: "", mobile_image_url: "", cta_link: "/products", is_active: true };

export default function AdminHeroSlides() {
  const [slides, setSlides] = useState<HeroSlide[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<HeroSlide | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [isSaving, setIsSaving] = useState(false);
  const { toast } = useToast();

  const fail = (error: { message: string }) =>
    toast({ title: "Could not save slide", description: error.message, variant: "destructive" });

  const fetchSlides = async () => {
    setIsLoading(true);
    const { data, error } = await supabase
      .from("hero_slides")
      .select("id, title, image_url, mobile_image_url, cta_link, sort_order, is_active")
      .order("sort_order")
      .order("created_at");
    if (error) toast({ title: "Could not load slides", description: error.message, variant: "destructive" });
    setSlides((data as HeroSlide[]) || []);
    setIsLoading(false);
  };

  useEffect(() => { fetchSlides(); }, []);

  const openForm = (slide?: HeroSlide) => {
    setEditing(slide ?? null);
    setForm(slide
      ? { title: slide.title || "", image_url: slide.image_url, mobile_image_url: slide.mobile_image_url || "", cta_link: slide.cta_link || "", is_active: slide.is_active ?? true }
      : emptyForm);
    setOpen(true);
  };

  const handleSave = async () => {
    if (!form.image_url) {
      toast({ title: "Upload the desktop image first", variant: "destructive" });
      return;
    }
    setIsSaving(true);
    const data = {
      title: form.title.trim() || "Slide",
      image_url: form.image_url,
      mobile_image_url: form.mobile_image_url || null,
      cta_link: form.cta_link.trim() || null,
      is_active: form.is_active,
      overlay: null,
    };
    const { error } = editing
      ? await supabase.from("hero_slides").update(data).eq("id", editing.id)
      : await supabase.from("hero_slides").insert({ ...data, sort_order: (slides.at(-1)?.sort_order ?? 0) + 1 });
    setIsSaving(false);
    if (error) { fail(error); return; }
    toast({ title: editing ? "Slide updated" : "Slide added" });
    setOpen(false);
    fetchSlides();
  };

  const run = async (op: PromiseLike<{ error: { message: string } | null }>) => {
    const { error } = await op;
    if (error) fail(error);
    fetchSlides();
  };

  const handleDelete = (id: string) => {
    if (confirm("Delete this slide?")) run(supabase.from("hero_slides").delete().eq("id", id));
  };

  // Swap positions with the neighbour; sort_order is rewritten as the list index so ties never stick.
  const move = async (index: number, dir: -1 | 1) => {
    const order = [...slides];
    const [item] = order.splice(index, 1);
    order.splice(index + dir, 0, item!);
    const results = await Promise.all(order.map((s, i) => supabase.from("hero_slides").update({ sort_order: i }).eq("id", s.id)));
    const error = results.find((r) => r.error)?.error;
    if (error) fail(error);
    fetchSlides();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Homepage slider. Upload finished banner artwork (text included in the image): desktop 2172 × 724 px, mobile 1024 × 1536 px.
        </p>
        <Button onClick={() => openForm()} className="gap-2"><Plus className="h-4 w-4" />Add Slide</Button>
      </div>

      <Card className="shadow-card">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin" /></div>
          ) : slides.length === 0 ? (
            <div className="py-12 text-center"><ImageIcon className="mx-auto mb-4 h-12 w-12 text-muted-foreground" /><p className="text-muted-foreground">No slides yet</p></div>
          ) : (
            <ul className="divide-y">
              {slides.map((slide, i) => (
                <li key={slide.id} className="flex items-center gap-4 p-3">
                  <SignedImage src={slide.image_url} alt="" className="h-16 w-48 shrink-0 rounded object-cover bg-muted" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{slide.title || "Slide"}</p>
                    <p className="truncate text-xs text-muted-foreground">{slide.cta_link || "No link"}</p>
                  </div>
                  <Switch
                    checked={!!slide.is_active}
                    onCheckedChange={(c) => run(supabase.from("hero_slides").update({ is_active: c }).eq("id", slide.id))}
                    aria-label="Show on website"
                  />
                  <Button variant="ghost" size="icon" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up"><ArrowUp className="h-4 w-4" /></Button>
                  <Button variant="ghost" size="icon" disabled={i === slides.length - 1} onClick={() => move(i, 1)} aria-label="Move down"><ArrowDown className="h-4 w-4" /></Button>
                  <Button variant="ghost" size="icon" onClick={() => openForm(slide)} aria-label="Edit"><Pencil className="h-4 w-4" /></Button>
                  <Button variant="ghost" size="icon" className="text-destructive" onClick={() => handleDelete(slide.id)} aria-label="Delete"><Trash2 className="h-4 w-4" /></Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader><DialogTitle>{editing ? "Edit Slide" : "Add Slide"}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Desktop image <span className="text-xs text-muted-foreground">(required, 2172 × 724 px)</span></Label>
              <ImageUpload value={form.image_url} onChange={(url) => setForm((p) => ({ ...p, image_url: url }))} bucket="product-images" />
            </div>
            <div className="space-y-2">
              <Label>Mobile image <span className="text-xs text-muted-foreground">(optional, 1024 × 1536 px portrait; desktop image is used if empty)</span></Label>
              <ImageUpload value={form.mobile_image_url} onChange={(url) => setForm((p) => ({ ...p, mobile_image_url: url }))} bucket="product-images" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Link when clicked</Label>
                <Input value={form.cta_link} onChange={(e) => setForm((p) => ({ ...p, cta_link: e.target.value }))} placeholder="/products?category=sweets" />
              </div>
              <div className="space-y-2">
                <Label>Name <span className="text-xs text-muted-foreground">(for screen readers)</span></Label>
                <Input value={form.title} onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))} placeholder="Diwali Sweets Sale" />
              </div>
            </div>
            <div className="flex items-center justify-between">
              <Label>Show on website</Label>
              <Switch checked={form.is_active} onCheckedChange={(c) => setForm((p) => ({ ...p, is_active: c }))} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={isSaving}>
              {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{editing ? "Update" : "Add Slide"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
