// Produce an offline .xlsx package. All user text is written as literal inline strings.
function excelWorkbook(sheets) {
  const encoder = new TextEncoder();
  const encode = text => encoder.encode(text);
  const xml = text => String(text).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const root = 'http://schemas.openxmlformats.org/';
  const office = root + 'officeDocument/2006/relationships';
  const pack = root + 'package/2006/';
  const main = root + 'spreadsheetml/2006/main';
  const contentType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
  const entries = [];
  function add(name, body) { entries.push([encode(name), encode('<?xml version="1.0" encoding="UTF-8"?>'+body)]); }
  const rel = (id,type,target) => '<Relationship Id="rId'+id+'" Type="'+office+'/'+type+'" Target="'+target+'"/>';
  const override = (path,type) => '<Override PartName="/'+path+'" ContentType="'+contentType+type+'+xml"/>';
  add('[Content_Types].xml','<Types xmlns="'+pack+'content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+override('xl/workbook.xml','sheet.main')+sheets.map((_,i)=>override('xl/worksheets/sheet'+(i+1)+'.xml','worksheet')).join('')+'</Types>');
  add('_rels/.rels','<Relationships xmlns="'+pack+'relationships">'+rel(1,'officeDocument','xl/workbook.xml')+'</Relationships>');
  add('xl/workbook.xml','<workbook xmlns="'+main+'" xmlns:r="'+office+'"><sheets>'+sheets.map(([name],i)=>'<sheet name="'+xml(name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>');
  add('xl/_rels/workbook.xml.rels','<Relationships xmlns="'+pack+'relationships">'+sheets.map((_,i)=>rel(i+1,'worksheet','worksheets/sheet'+(i+1)+'.xml')).join('')+'</Relationships>');
  sheets.forEach(([,rows],i)=>{
    const cells=rows.map((row,j)=>'<row r="'+(j+1)+'">'+row.map((v,c)=>{
      let ref=String.fromCharCode(65+c)+(j+1);
      return typeof v==='number' ? '<c r="'+ref+'"><v>'+v+'</v></c>' : '<c r="'+ref+'" t="inlineStr"><is><t xml:space="preserve">'+xml(v??'')+'</t></is></c>';
    }).join('')+'</row>').join('');
    add('xl/worksheets/sheet'+(i+1)+'.xml','<worksheet xmlns="'+main+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="12" width="24" customWidth="1"/></cols><sheetData>'+cells+'</sheetData></worksheet>');
  });
  const crcTable=Array.from({length:256},(_,n)=>{for(let j=0;j<8;j++)n=n&1?(n>>>1)^0xedb88320:n>>>1;return n>>>0});
  const crc=data=>{let v=0xffffffff;for(const b of data)v=(v>>>8)^crcTable[(v^b)&255];return (v^0xffffffff)>>>0};
  const header=(size,fields)=>{let a=new Uint8Array(size),v=new DataView(a.buffer);for(const [offset,width,value] of fields)v[width===2?'setUint16':'setUint32'](offset,value,true);return a};
  let offset=0, centralSize=0;const files=[],central=[];
  for(const [name,data] of entries){
    const checksum=crc(data),n=name.length,len=data.length;
    files.push(header(30,[[0,4,0x04034b50],[4,2,20],[12,2,33],[14,4,checksum],[18,4,len],[22,4,len],[26,2,n]]),name,data);
    central.push(header(46,[[0,4,0x02014b50],[4,2,20],[6,2,20],[14,2,33],[16,4,checksum],[20,4,len],[24,4,len],[28,2,n],[42,4,offset]]),name);
    offset+=30+n+len;centralSize+=46+n;
  }
  return new Blob([...files,...central,header(22,[[0,4,0x06054b50],[8,2,entries.length],[10,2,entries.length],[12,4,centralSize],[16,4,offset]])],{type:contentType+'sheet'});
}

function exportRows(list,keys){
 return [keys,...list.map(row=>keys.map(k=>typeof row[k]==='object'&&row[k]!==null?JSON.stringify(row[k]):row[k]??''))];
}
function downloadSheets(name,sheets){
 const url=URL.createObjectURL(excelWorkbook(sheets)),link=document.createElement('a');
 link.href=url;link.download=name.replace(/[^\w.-]+/g,'_')+'.xlsx';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
