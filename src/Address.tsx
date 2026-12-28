// The delivery address. It stays in this browser: it is not sent to the model or to any agent.
import { useState, type FormEvent } from "react";

export type Address = { name: string; phone: string; line: string; city: string; pin: string; country: string };
const KEY = "harness-address-v1";
const FIELDS: [keyof Address, string, string][] = [
  ["name", "Full name", "name"], ["phone", "Phone", "tel"], ["line", "House, street, area", "street-address"],
  ["city", "City", "address-level2"], ["pin", "PIN / postal code", "postal-code"], ["country", "Country", "country-name"],
];

export function loadAddress(): Address | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null");
  } catch {
    return null;
  }
}
export const clearAddress = () => localStorage.removeItem(KEY);
export const addressLine = (a: Address) => `${a.name}, ${a.line}, ${a.city} ${a.pin}, ${a.country} · ${a.phone}`;

export function AddressCard({ className }: { className: string }) {
  const [value, setValue] = useState<Address>(() => loadAddress() ?? { name: "", phone: "", line: "", city: "", pin: "", country: "" });
  const [saved, setSaved] = useState(false);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(FIELDS.map(([key]) => [key, value[key].trim()]))));
    setSaved(true);
  };
  return (
    <form onSubmit={submit} className={className + " grid gap-3 sm:grid-cols-2"}>
      <p className="m-0 sm:col-span-2">Delivery address<small className="block text-[12px] text-muted-foreground">Shown before you pay for goods. Saved in this browser only.</small></p>
      {FIELDS.map(([key, label, fill]) => (
        <label key={key} className={"grid gap-1 text-[12px] text-muted-foreground" + (key === "line" ? " sm:col-span-2" : "")}>
          {label}
          <input required autoComplete={fill} className="w-full rounded-sm border border-border bg-background px-2.5 py-2 text-[14px] text-foreground outline-none focus:border-ring"
            value={value[key]} onChange={(event) => { setSaved(false); setValue({ ...value, [key]: event.target.value }); }} />
        </label>
      ))}
      <div className="flex items-center justify-end gap-3 sm:col-span-2">
        {saved && <span role="status" className="text-[12px] text-muted-foreground">Saved</span>}
        <button type="submit" className="h-8 rounded-full bg-primary px-4 text-[13px] text-primary-foreground">Save address</button>
      </div>
    </form>
  );
}
