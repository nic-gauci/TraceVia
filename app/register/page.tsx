import type { Metadata } from "next";
import AuthScreen from "../AuthScreen";

export const metadata:Metadata={title:"Create an account — Tracevia",description:"Create a Tracevia workspace for AML screening and KYC client files.",alternates:{canonical:"/register"}};

export default function RegisterPage(){return <AuthScreen key="register" mode="register"/>}
