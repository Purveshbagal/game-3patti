export default function CustomerFields({ c = {} }) {
  return (
    <>
      <label>Customer name<input name="name" required maxLength={100} defaultValue={c.name} /></label>
      <label>Mobile number<input name="mobile" type="tel" required defaultValue={c.mobile} /></label>
      <label>Address<input name="address" maxLength={300} defaultValue={c.address} /></label>
      <label>City<input name="city" maxLength={100} defaultValue={c.city} /></label>
    </>
  );
}
