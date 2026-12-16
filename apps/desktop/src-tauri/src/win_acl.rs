use std::ffi::c_void;
use std::io;
use std::mem::size_of;
use std::os::windows::ffi::OsStrExt;
use std::path::Path;

use windows_sys::Win32::Foundation::CloseHandle;
use windows_sys::Win32::Security::Authorization::{SetNamedSecurityInfoW, SE_FILE_OBJECT};
use windows_sys::Win32::Security::{
    AddAccessAllowedAce, GetLengthSid, GetTokenInformation, InitializeAcl, TokenUser,
    ACCESS_ALLOWED_ACE, ACL, ACL_REVISION, DACL_SECURITY_INFORMATION,
    PROTECTED_DACL_SECURITY_INFORMATION, TOKEN_QUERY, TOKEN_USER,
};
use windows_sys::Win32::System::Threading::{GetCurrentProcess, OpenProcessToken};

// STANDARD_RIGHTS_REQUIRED | SYNCHRONIZE | FILE_READ_DATA..FILE_WRITE_EA style mask.
const FILE_ALL_ACCESS: u32 = 0x001F_01FF;

/// Replaces the file's DACL with a single protected ACE granting full access to
/// the current user only. This is the Windows equivalent of chmod 0600 for
/// `master.key`.
pub fn restrict_to_current_user(path: &Path) -> io::Result<()> {
    unsafe {
        let mut token = std::ptr::null_mut();
        if OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token) == 0 {
            return Err(io::Error::last_os_error());
        }

        let result = restrict_with_token(token, path);
        CloseHandle(token);
        result
    }
}

unsafe fn restrict_with_token(
    token: windows_sys::Win32::Foundation::HANDLE,
    path: &Path,
) -> io::Result<()> {
    let mut needed: u32 = 0;
    GetTokenInformation(token, TokenUser, std::ptr::null_mut(), 0, &mut needed);
    if needed == 0 {
        return Err(io::Error::last_os_error());
    }
    // usize words keep the TOKEN_USER structure naturally aligned.
    let mut buffer = vec![0usize; (needed as usize).div_ceil(size_of::<usize>())];
    if GetTokenInformation(
        token,
        TokenUser,
        buffer.as_mut_ptr() as *mut c_void,
        needed,
        &mut needed,
    ) == 0
    {
        return Err(io::Error::last_os_error());
    }
    let token_user = std::ptr::read_unaligned(buffer.as_ptr() as *const TOKEN_USER);
    let sid = token_user.User.Sid;
    let sid_len = GetLengthSid(sid) as usize;

    // ACL header + one ACCESS_ALLOWED_ACE. The ACE struct already contains the
    // first DWORD of the SID (SidStart), so subtract it before adding the SID.
    let ace_bytes = size_of::<ACCESS_ALLOWED_ACE>() - size_of::<u32>() + sid_len;
    let acl_bytes = size_of::<ACL>() + ace_bytes;
    let mut acl_storage = vec![0u32; acl_bytes.div_ceil(4)];
    let acl = acl_storage.as_mut_ptr() as *mut ACL;
    if InitializeAcl(acl, acl_bytes as u32, ACL_REVISION) == 0 {
        return Err(io::Error::last_os_error());
    }
    if AddAccessAllowedAce(acl, ACL_REVISION, FILE_ALL_ACCESS, sid) == 0 {
        return Err(io::Error::last_os_error());
    }

    let wide: Vec<u16> = path
        .as_os_str()
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    let error = SetNamedSecurityInfoW(
        wide.as_ptr(),
        SE_FILE_OBJECT,
        DACL_SECURITY_INFORMATION | PROTECTED_DACL_SECURITY_INFORMATION,
        std::ptr::null_mut(),
        std::ptr::null_mut(),
        acl,
        std::ptr::null(),
    );
    if error != 0 {
        return Err(io::Error::from_raw_os_error(error as i32));
    }
    Ok(())
}
