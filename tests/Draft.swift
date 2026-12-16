import AppKit
let app=NSApplication.shared
app.setActivationPolicy(.regular)
let menu=NSMenu()
let edit=NSMenu(title:"Edit")
edit.addItem(withTitle:"Paste",action:#selector(NSText.paste(_:)),keyEquivalent:"v")
menu.addItem(NSMenuItem())
let editItem=NSMenuItem()
menu.addItem(editItem)
editItem.submenu=edit
app.mainMenu=menu
let win=NSWindow(contentRect:NSRect(x:80,y:260,width:520,height:220),styleMask:[.titled,.closable,.resizable],backing:.buffered,defer:false)
win.title="VoklFlow local test · unsent draft"
let field=NSTextView(frame:NSRect(x:16,y:90,width:488,height:115))
field.font=NSFont.systemFont(ofSize:18)
field.string="Draft: "
win.contentView!.addSubview(field)
let other=NSTextField(frame:NSRect(x:16,y:18,width:485,height:44))
other.placeholderString="Different field"
win.contentView!.addSubview(other)
win.makeKeyAndOrderFront(nil)
app.activate(ignoringOtherApps:true)
win.makeFirstResponder(field)
field.setSelectedRange(NSRange(location:7,length:0))
let path=CommandLine.arguments[1]
Timer.scheduledTimer(withTimeInterval:0.1,repeats:true){ _ in
 if FileManager.default.fileExists(atPath:path+".switch") && win.firstResponder===field{win.makeFirstResponder(other)}
 let result=["draft":field.string,"other":other.stringValue,"active":app.isActive ? "yes":"no"]
 try? JSONSerialization.data(withJSONObject:result).write(to:URL(fileURLWithPath:path),options:.atomic)
}
app.run()
