Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")

scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
appRoot = fso.GetParentFolderName(fso.GetParentFolderName(scriptDir))
hostScript = fso.BuildPath(scriptDir, "argus-host.mjs")
nodePathFile = fso.BuildPath(appRoot, "node-path.txt")

nodeExe = "node.exe"
If fso.FileExists(nodePathFile) Then
    Set f = fso.OpenTextFile(nodePathFile, 1)
    candidate = Trim(f.ReadLine)
    f.Close
    If candidate <> "" And fso.FileExists(candidate) Then
        nodeExe = candidate
    End If
End If

cmd = """" & nodeExe & """ """ & hostScript & """"
shell.Run cmd, 0, False
