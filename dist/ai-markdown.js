// Only fixed elements and text nodes are created from model output.
function renderAiMarkdown(body, source) {
  const blocks = document.createDocumentFragment();
  const lines = source.split(/\r\n?|\n/);

  function inline(parent, value, cell = false) {
    const pattern = /(`+)([^`\n]+?)\1|(\*\*|__)(?!\s)(.+?)\3|\*([^*\n]+?)\*|(?<![\w_])_([^_\n]+?)_(?![\w_])|\\\(.+?\\\)|<br\s*\/?>/giu;
    let last = 0;
    for (const m of value.matchAll(pattern)) {
      parent.append(value.slice(last,m.index));
      if (m[1]) {
        const code=document.createElement('code');
        code.textContent=m[2]; parent.append(code);
      } else if (m[3] || m[5] || m[6]) {
        const el=document.createElement(m[3]?'strong':'em');
        if (m[3]) inline(el,m[4],cell);
        else el.textContent=m[5]??m[6];
        parent.append(el);
      } else if (cell && m[0].startsWith('<')) {
        parent.append(document.createElement('br'));
      } else parent.append(m[0]);
      last=m.index+m[0].length;
    }
    parent.append(value.slice(last));
  }

  // Escaped pipes and pipes inside a closed code span belong to the cell.
  function cells(line) {
    const value=line.trim(), result=[];
    let field='',last=0,divider=false;
    for (const m of value.matchAll(/\\\||(`+)(?!`)(.*?)\1(?!`)|\|/gu)) {
      field+=value.slice(last,m.index);
      if (m[0]==='|') {
        divider=true;
        if (m.index!==0) result.push(field.trim());
        field='';
      } else field+=m[0]==='\\|'?'|':m[0];
      last=m.index+m[0].length;
    }
    if (!divider) return null;
    if (last<value.length || !value.endsWith('|')) result.push((field+value.slice(last)).trim());
    return result;
  }
  function tableRow(section,values,tag,alignments) {
    const row=document.createElement('tr');
    for (const [index,text] of values.entries()) {
      const cell=document.createElement(tag);
      if (tag==='th') cell.scope='col';
      if (alignments[index]) cell.style.textAlign=alignments[index];
      inline(cell,text,true);row.append(cell);
    }
    section.append(row);
  }
  function parse(parent, lines, depth=0) {
    let paragraph, lists=[];
    function endBlock(){paragraph=null;lists=[];}
    for (let i=0;i<lines.length;i++) {
      const line=lines[i];
      if (!line.trim()) {paragraph=null;continue;}
      const fence=line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
      if (fence) {
        endBlock();
        const pre=document.createElement('pre'),code=document.createElement('code');
        const close=new RegExp('^ {0,3}'+fence[1][0]+'{'+fence[1].length+',}\\s*$');
        const content=[];
        while (++i<lines.length && !close.test(lines[i])) content.push(lines[i]);
        code.textContent=content.join('\n');pre.append(code);parent.append(pre);continue;
      }
      if (line.trim()==='\\[') {
        endBlock();
        const p=document.createElement('p'),content=[line];
        while (i+1<lines.length) {content.push(lines[++i]);if(lines[i].trim()==='\\]')break;}
        p.textContent=content.join('\n');parent.append(p);continue;
      }
      if (/^ {0,3}>/.test(line) && depth<12) {
        endBlock();
        const quote=document.createElement('blockquote'),content=[];
        do {content.push(lines[i].replace(/^ {0,3}> ?/,''));i++;}
        while(i<lines.length && /^ {0,3}>/.test(lines[i]));
        i--;parse(quote,content,depth+1);parent.append(quote);continue;
      }
      const heading=line.match(/^ {0,3}(#{1,6})\s+(.+)$/);
      if (heading) {
        endBlock();
        const el=document.createElement('h'+heading[1].length);
        inline(el,heading[2].replace(/\s+#+\s*$/,''));parent.append(el);continue;
      }
      if (/^ {0,3}(?:(?:-\s*){3,}|(?:\*\s*){3,}|(?:_\s*){3,})$/.test(line)) {
        endBlock();parent.append(document.createElement('hr'));continue;
      }
      const header=line.includes('|') && cells(line);
      const rules=header && lines[i+1]?.includes('|') && cells(lines[i+1]);
      if (header && rules?.length===header.length && rules.every(x=>/^:?-{3,}:?$/.test(x))) {
        endBlock();i++;
        const wrap=document.createElement('div'),table=document.createElement('table');
        wrap.className='ai-table';wrap.tabIndex=0;
        wrap.setAttribute('role','region');wrap.setAttribute('aria-label','回答表格');
        const align=rules.map(x=>x.startsWith(':')&&x.endsWith(':')?'center':x.endsWith(':')?'right':'');
        tableRow(table.createTHead(),header,'th',align);
        const tbody=table.createTBody();
        while (i+1<lines.length) {
          const values=cells(lines[i+1]);
          if (!values) break;
          i++;tableRow(tbody,values,'td',align);
        }
        wrap.append(table);parent.append(wrap);continue;
      }
      const item=line.match(/^(\s*)(?:([-+*])|(\d{1,9})[.)])\s+(.*)$/u);
      if (item) {
        paragraph=null;
        const indent=item[1].length,tag=item[2]?'ul':'ol';
        while(lists.length && lists.at(-1).indent>indent) lists.pop();
        let list=lists.at(-1);
        if (list?.indent===indent && list.el.localName!==tag){lists.pop();list=lists.at(-1);}
        if (!list || list.indent<indent) {
          const el=document.createElement(tag);
          if (tag==='ol') el.start=Number(item[3]);
          (list?.li??parent).append(el);
          list={el,indent};lists.push(list);
        }
        list.li=document.createElement('li');
        inline(list.li,item[4]);list.el.append(list.li);continue;
      }
      const list=lists.at(-1);
      if (list && line.search(/\S/)>list.indent) {
        list.li.append(document.createElement('br'));inline(list.li,line.trimStart());continue;
      }
      lists=[];
      if (!paragraph) {paragraph=document.createElement('p');parent.append(paragraph);}
      else paragraph.append('\n');
      inline(paragraph,line);
    }
  }
  parse(blocks,lines);
  // Leave completed blocks mounted; retain the reader's horizontal scroll
  // and keyboard focus while later rows arrive in the same table.
  const nodes=[...blocks.childNodes];
  for (const [i,next] of nodes.entries()) {
    const old=body.childNodes[i];
    if (!old) body.append(next);
    else if (!old.isEqualNode(next)) {
      if (old.classList.contains('ai-table') && next.classList.contains('ai-table')) {
        const left=old.scrollLeft;old.replaceChildren(...next.childNodes);old.scrollLeft=left;
      } else old.replaceWith(next);
    }
  }
  while (body.childNodes.length>nodes.length) body.lastChild.remove();
}
