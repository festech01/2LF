const priceMeasures=['piece','bag','kg','g','litre','tray','egg','head','service'];
function priceFields(r={}){
 return '<fieldset class="pricing" id="pricing"><legend>Price breakdown</legend><label>Quantity<input name="priceQty" type="number" inputmode="decimal" min="0.001" step="0.001" max="999999999" placeholder="e.g. 3" value="'+(r.priceQty??'')+'"></label><label>Unit<select name="priceUom">'+priceMeasures.map(u=>'<option '+(u===r.priceUom?'selected':'')+'>'+u+'</option>').join('')+'</select></label><label>Price per unit (₦)<input name="unitPrice" type="number" inputmode="decimal" min="0.01" step="0.01" max="999999999" placeholder="e.g. 12000" value="'+(r.unitPrice??'')+'"></label><small>Enter quantity and price to calculate the total, or leave both blank and enter the receipt total.</small></fieldset>';
}
function bindPricing(form,enabled){
 const {priceQty,unitPrice,value}=form.elements,group=form.querySelector('#pricing');
 function update(){
  const use=enabled();group.hidden=!use;group.disabled=!use;
  const priced=use&&(priceQty.value!==''||unitPrice.value!=='');
  priceQty.required=unitPrice.required=priced;
  if(priced){
   const kobo=Math.round(Number(unitPrice.value)*100),thousandths=Math.round(Number(priceQty.value)*1000);
   const amount=Math.round(kobo*thousandths/1000);
   value.value=priceQty.value&&unitPrice.value&&Number.isSafeInteger(kobo*thousandths)&&amount>0?(amount/100).toFixed(2):'';
   unitPrice.setCustomValidity(priceQty.value&&unitPrice.value&&!value.value?'Enter amounts that give a representable positive total.':'');
  }else{unitPrice.setCustomValidity('');if(value.readOnly)value.value=''}
  value.readOnly=priced;
 }
 priceQty.oninput=unitPrice.oninput=update;update();return update;
}
function priceData(fields){
 return fields.priceQty&&fields.unitPrice?{priceQty:Number(fields.priceQty),unitPrice:Number(fields.unitPrice),priceUom:fields.priceUom}:{priceQty:null,unitPrice:null,priceUom:null};
}
